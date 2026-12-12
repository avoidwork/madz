import { constants as fsConstants, lstatSync } from "node:fs";
import { execFile } from "node:child_process";
import { open, readdir, realpath } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join, relative, sep } from "node:path";
import { promisify } from "node:util";
import { chunkContentTokens, DEFAULT_TOKEN_BUDGET, DEFAULT_TOKEN_OVERLAP } from "./chunker.js";
import { LOCAL_MODEL_ID, EMBEDDING_DIM } from "./embedder.js";
import {
	DEFAULT_EXCLUDE,
	DEFAULT_INCLUDE,
	debug,
	getDefaultMaxFileSize,
	hasNullBytes,
	isBinaryPath,
	isSecretFile,
	warn,
} from "./fileFilters.js";

export { DEFAULT_EXCLUDE, DEFAULT_INCLUDE };

const CONFIG_HASH_KEY = "__configHash__";
const O_NOFOLLOW = fsConstants.O_NOFOLLOW ?? 0;
const execFileAsync = promisify(execFile);

/**
 * Map of git blob SHAs for a work tree's index, plus the set of dirty paths.
 *
 * `git ls-files -s` reads the index, not the working tree — zero file reads,
 * measured 2.64 ms on a 2,734-file repo and 14 ms on a 37,901-entry tree.
 * The index SHA is stale for dirty (unstaged) files, so `diff-index --raw HEAD`
 * identifies those separately; they must be hashed locally.
 *
 * @param {string} rootDir - Project root (must be a git work tree)
 * @returns {Promise<{blobs: Map<string, string>, dirty: Set<string>}|null>} null when not a git work tree or git fails
 */
async function gitState(rootDir) {
	try {
		const { stdout: lsOut } = await execFileAsync("git", ["ls-files", "-s", "-z"], {
			cwd: rootDir,
			maxBuffer: 1 << 28,
		});
		const blobs = new Map();
		// NUL-separated records: "<mode> <sha> <stage>\t<path>" (ls-files -s
		// omits the object type — it is always "blob" for regular files).
		for (const rec of lsOut.split("\0")) {
			if (!rec) continue;
			const tab = rec.indexOf("\t");
			if (tab === -1) continue;
			const meta = rec.slice(0, tab).split(" ");
			const path = rec.slice(tab + 1);
			if (meta.length >= 3) blobs.set(path, meta[1]);
		}

		const dirty = new Set();
		try {
			const { stdout: diffOut } = await execFileAsync(
				"git",
				["diff-index", "--raw", "HEAD", "--"],
				{ cwd: rootDir, maxBuffer: 1 << 28 },
			);
			for (const line of diffOut.split("\n")) {
				if (!line) continue;
				// ":100644 100644 <sha> <sha> M\tpath"
				const tab = line.indexOf("\t");
				if (tab !== -1) dirty.add(line.slice(tab + 1));
			}
		} catch {
			// No HEAD yet (fresh repo with no commits): treat everything as dirty
			// so nothing is trusted from the index.
			for (const p of blobs.keys()) dirty.add(p);
		}
		return { blobs, dirty };
	} catch (err) {
		debug(`git state unavailable: ${err.message}`);
		return null;
	}
}

/**
 * Embed chunks, reusing cached embeddings for chunks whose text was already
 * embedded (content-addressed cache). Only cache misses reach the embedder.
 *
 * @param {Array<{content: string}>} chunks - Chunks to embed
 * @param {object} embedder - Embedder instance
 * @param {object} store - Vector store (for the embedding cache)
 * @param {boolean} hasCache - Whether the store exposes getEmbedding/setEmbedding
 * @returns {Promise<Float32Array[]>} Embeddings, one per chunk, in order
 */
async function embedChunks(chunks, embedder, store, hasCache) {
	if (!hasCache) return embedder.embed(chunks.map((c) => c.content));

	const hashes = chunks.map((c) => createHash("sha256").update(c.content).digest("hex"));
	const results = Array.from({ length: chunks.length });
	/** @type {number[]} */
	const misses = [];
	for (let i = 0; i < chunks.length; i++) {
		const cached = store.getEmbedding(hashes[i]);
		if (cached) {
			results[i] = cached;
		} else {
			misses.push(i);
		}
	}

	if (misses.length > 0) {
		const embeddings = await embedder.embed(misses.map((i) => chunks[i].content));
		for (let j = 0; j < misses.length; j++) {
			const i = misses[j];
			results[i] = embeddings[j];
			store.setEmbedding(hashes[i], embeddings[j]);
		}
	}

	return results;
}

/**
 * Cheap stat for the skip test. Does not read the file and does not follow
 * symlinks — lstat on a symlink reports isFile() === false, so symlinks are
 * refused here without needing realpath.
 *
 * Synchronous by design: this runs inside a Piscina worker thread, so blocking
 * is free, and lstatSync is ~12x faster than awaiting fs.promises.lstat
 * sequentially (54 ms vs 641 ms on 23,687 files).
 *
 * This is a *filter*, not a security boundary: the confinement guarantee
 * (realpath + startsWith + O_NOFOLLOW) stays in readConfined on the read path.
 *
 * @param {string} realRoot - realpath of the root directory
 * @param {string} relPath - Path relative to the root
 * @returns {{mtimeMs: number, size: number}|null} null when not a regular file
 */
function statFast(realRoot, relPath) {
	try {
		const st = lstatSync(join(realRoot, relPath));
		if (!st.isFile()) return null; // symlinks, dirs, sockets, fifos
		return { mtimeMs: st.mtimeMs, size: st.size };
	} catch (err) {
		debug(`lstat ${relPath} failed: ${err.message}`);
		return null;
	}
}

/**
 * Compile a glob pattern into a RegExp. Supports `**`, `*`, `?`; everything
 * else is matched literally. Patterns match against `/`-separated paths.
 * @param {string} pattern - Glob pattern
 * @returns {RegExp}
 */
export function compileGlob(pattern) {
	const p = pattern.replace(/\\/g, "/");
	let re = "^";
	let i = 0;
	while (i < p.length) {
		const ch = p[i];
		if (ch === "*" && p[i + 1] === "*") {
			if (p[i + 2] === "/") {
				re += "(?:.*/)?";
				i += 3;
			} else {
				re += ".*";
				i += 2;
			}
		} else if (ch === "*") {
			re += "[^/]*";
			i += 1;
		} else if (ch === "?") {
			re += "[^/]";
			i += 1;
		} else {
			re += ch.replace(/[.+^${}()|[\]\\/-]/g, "\\$&");
			i += 1;
		}
	}
	return new RegExp(re + "$");
}

/** @param {string[]} patterns - Globs */
function compileAll(patterns) {
	return patterns.map(compileGlob);
}

/** @param {string} p - Path possibly using OS separators */
function toPosix(p) {
	return sep === "/" ? p : p.split(sep).join("/");
}

/**
 * Recursively scan a directory for source files matching include/exclude patterns.
 * Binary and secret-looking files are skipped. Directory traversal is governed by
 * the exclude patterns — dot-prefixed directories are NOT skipped unconditionally,
 * so `.github/instructions/` and similar are indexed when the patterns match.
 *
 * @param {string} rootDir - Root directory to scan
 * @param {string[]} includePatterns - Glob patterns for files to include
 * @param {string[]} excludePatterns - Glob patterns for files to exclude
 * @param {function} [onExcluded] - Called with the number of files skipped by exclusion
 * @returns {Promise<string[]>} Array of file paths (POSIX separators) relative to rootDir
 */
async function scanFiles(rootDir, includePatterns, excludePatterns, onExcluded) {
	const files = [];
	let excluded = 0;
	const includes = compileAll(includePatterns);
	const excludes = compileAll(excludePatterns);
	const isExcluded = (rel) => excludes.some((re) => re.test(rel));

	async function walk(dir) {
		let entries;
		try {
			entries = await readdir(dir, { withFileTypes: true });
		} catch (err) {
			debug(`readdir ${dir} failed: ${err.message}`);
			return;
		}

		for (const entry of entries) {
			const fullPath = join(dir, entry.name);
			const relPath = toPosix(relative(rootDir, fullPath));

			if (entry.isDirectory()) {
				if (isExcluded(relPath + "/")) {
					excluded++;
					continue;
				}
				await walk(fullPath);
			} else if (entry.isFile()) {
				if (isBinaryPath(entry.name) || isSecretFile(entry.name)) continue;
				if (isExcluded(relPath)) {
					excluded++;
					continue;
				}
				if (includes.some((re) => re.test(relPath))) {
					files.push(relPath);
				}
			}
		}
	}

	await walk(rootDir);
	onExcluded?.(excluded);
	return files.sort();
}

/**
 * Read a file only if it resolves inside the (real) root. Opens with
 * O_NOFOLLOW where supported.
 * @param {string} realRoot - realpath of the root directory
 * @param {string} fullPath - Candidate file path
 * @returns {Promise<{content: string, mtimeMs: number, size: number}|null>} null when skipped
 */
async function readConfined(realRoot, fullPath) {
	let real;
	try {
		real = await realpath(fullPath);
	} catch (err) {
		debug(`realpath ${fullPath} failed: ${err.message}`);
		return null;
	}
	if (!real.startsWith(realRoot + sep)) {
		warn(`skipping ${fullPath}: resolves outside root`);
		return null;
	}
	const fh = await open(real, fsConstants.O_RDONLY | O_NOFOLLOW);
	try {
		const st = await fh.stat();
		if (!st.isFile()) return null;
		return { content: await fh.readFile("utf-8"), mtimeMs: st.mtimeMs, size: st.size };
	} finally {
		await fh.close();
	}
}

/**
 * Index project source files into the vector store.
 *
 * @param {object} store - Vector store instance (from createVectorStore)
 * @param {object} embedder - Embedder instance (from createEmbedder)
 * @param {object} options - Indexing options
 * @param {string} options.rootDir - Project root directory
 * @param {number} [options.tokenBudget=384] - Maximum tokens per chunk
 * @param {number} [options.tokenOverlap=32] - Overlap tokens between chunks
 * @param {number} [options.maxFileSize] - Max file size in bytes (default: `vector.maxFileSize`)
 * @param {string[]} [options.include] - Include patterns
 * @param {string[]} [options.exclude] - Exclude patterns
 * @param {string} [options.model] - Embedding model label (part of the config hash)
 * @param {string} [options.modelId] - Embedding model identifier (part of the config hash)
 * @param {number} [options.dim] - Embedding dimension (part of the config hash)
 * @param {boolean} [options.force=false] - Force re-index all files
 * @param {function} [options.onProgress] - Progress callback (current, total, filePath)
 * @param {AbortSignal} [options.signal] - Abort signal
 * @param {Function} [options.tokenizer] - Tokenizer callable (injected for tests)
 * @returns {Promise<{indexed: number, skipped: number, errors: number, removed: number, skippedByExclude: number, errorDetails: Array<{file: string, message: string}>}>}
 */
export async function reindex(store, embedder, options) {
	const {
		rootDir,
		tokenBudget = DEFAULT_TOKEN_BUDGET,
		tokenOverlap = DEFAULT_TOKEN_OVERLAP,
		maxFileSize = getDefaultMaxFileSize(),
		include = DEFAULT_INCLUDE,
		exclude = DEFAULT_EXCLUDE,
		model,
		modelId = embedder?.modelId ?? LOCAL_MODEL_ID,
		dim = embedder?.dim ?? EMBEDDING_DIM,
		force = false,
		onProgress,
		signal,
		tokenizer,
	} = options;

	if (!rootDir) throw new Error("reindex: rootDir is required");

	const realRoot = await realpath(rootDir);

	// Git fast path: when the root is a work tree, the index hands us blob SHAs
	// for every clean file with zero file reads. Dirty files (index SHA is stale)
	// are hashed locally. Falls back to null — and the stat+hash path — when git
	// is unavailable or the tree is not a work tree. This is an optimization,
	// never a requirement.
	const git = await gitState(rootDir);
	const hasEmbeddingCache =
		typeof store.getEmbedding === "function" && typeof store.setEmbedding === "function";

	// The hash includes the embedding model identity, so swapping models (even a
	// same-dimension one) invalidates the tracked state and forces a full reindex
	// rather than silently mixing incompatible vectors.
	const configHash = createHash("sha256")
		.update(
			JSON.stringify({
				model: model ?? null,
				modelId,
				dim,
				tokenBudget,
				tokenOverlap,
				include,
				exclude,
			}),
		)
		.digest("hex");

	// The tracked state lives in the DB (code_files + code_meta), so it can never
	// outlive the database it describes. A config change resets the active state
	// but the DB rows are still the only record of files indexed under a previous
	// config, and pruning below keeps them honest in every mode.
	const hasDbState =
		typeof store.getFileHashes === "function" && typeof store.getMeta === "function";
	const loadedState = hasDbState ? store.getFileHashes() : new Map();
	const storedConfigHash = hasDbState ? store.getMeta(CONFIG_HASH_KEY) : undefined;
	let activeState = force ? new Map() : loadedState;
	if (storedConfigHash !== configHash) {
		if (!force && storedConfigHash !== undefined) {
			debug("indexing config changed; performing full reindex");
		}
		activeState = new Map();
	}
	if (hasDbState) store.setMeta(CONFIG_HASH_KEY, configHash);

	let indexed = 0;
	let skipped = 0;
	let removed = 0;
	let skippedByExclude = 0;
	const errorDetails = [];

	const files = await scanFiles(realRoot, include, exclude, (count) => {
		skippedByExclude += count;
	});
	const fileSet = new Set(files);

	// Remove files that no longer exist / are no longer matched. The stale set is
	// seeded from the loaded state (not the possibly-reset active state) so force
	// and config-change runs still prune entries for deleted files.
	const stale = new Set([...loadedState.keys()].filter((k) => !fileSet.has(k)));
	if (typeof store.listFiles === "function") {
		for (const f of store.listFiles()) if (!fileSet.has(f)) stale.add(f);
	}
	for (const f of stale) {
		try {
			store.removeFile(f);
			removed++;
		} catch (err) {
			errorDetails.push({ file: f, message: `remove failed: ${err.message}` });
		}
		activeState.delete(f);
	}

	for (let i = 0; i < files.length; i++) {
		signal?.throwIfAborted();
		const relPath = files[i];
		const fullPath = join(realRoot, relPath);

		if (onProgress) onProgress(i + 1, files.length, relPath);

		try {
			// Stat fast path: skip unchanged files without reading them. The stat
			// snapshot is only as trustworthy as the mtime/size pair — the content
			// hash below is the authority when a file is actually read.
			const st = statFast(realRoot, relPath);
			if (!st) {
				skipped++;
				continue;
			}

			const prev = activeState.get(relPath);
			if (!force && prev && prev.mtimeMs === st.mtimeMs && prev.size === st.size) {
				skipped++;
				continue; // no read, no realpath, no open
			}

			// Git fast path: a clean file whose blob SHA matches the stored state
			// is byte-identical to what was indexed — refresh stat, skip the read
			// and the embed entirely. Dirty files fall through to the local hash.
			if (!force && git && prev && !git.dirty.has(relPath)) {
				const blobSha = git.blobs.get(relPath);
				if (blobSha && prev.contentHash === blobSha) {
					if (hasDbState) store.setFileHash(relPath, blobSha, st.mtimeMs, st.size);
					activeState.set(relPath, { contentHash: blobSha, mtimeMs: st.mtimeMs, size: st.size });
					skipped++;
					continue;
				}
			}

			// Only now pay for confinement + read.
			const file = await readConfined(realRoot, fullPath);
			if (!file) {
				skipped++;
				continue;
			}

			// Prefer the git blob SHA when available (content-addressed and
			// identical across clones); fall back to SHA-256 otherwise.
			const contentHash =
				git && !git.dirty.has(relPath) && git.blobs.get(relPath)
					? git.blobs.get(relPath)
					: createHash("sha256").update(file.content).digest("hex");
			if (!force && prev && prev.contentHash === contentHash) {
				// Touched but byte-identical (checkout, stash, rsync) — refresh the
				// stat snapshot and skip embedding.
				if (hasDbState) store.setFileHash(relPath, contentHash, file.mtimeMs, file.size);
				activeState.set(relPath, { contentHash, mtimeMs: file.mtimeMs, size: file.size });
				skipped++;
				continue;
			}

			if (file.size > maxFileSize || hasNullBytes(file.content)) {
				skipped++;
				continue;
			}

			const chunks = await chunkContentTokens(relPath, file.content, {
				tokenBudget,
				tokenOverlap,
				tokenizer,
			});
			if (chunks.length === 0) {
				skipped++;
				continue;
			}

			const embeddings = await embedChunks(chunks, embedder, store, hasEmbeddingCache);
			if (!Array.isArray(embeddings) || embeddings.length !== chunks.length) {
				throw new Error(
					`embedder returned ${Array.isArray(embeddings) ? embeddings.length : "non-array"} embeddings for ${chunks.length} chunks`,
				);
			}

			const storeChunks = chunks.map((c, idx) => ({ ...c, embedding: embeddings[idx] }));
			store.replaceFile(relPath, storeChunks);

			if (hasDbState) store.setFileHash(relPath, contentHash, file.mtimeMs, file.size);
			activeState.set(relPath, { contentHash, mtimeMs: file.mtimeMs, size: file.size });
			indexed++;
		} catch (err) {
			if (signal?.aborted) throw err;
			warn(`Error indexing ${relPath}: ${err.message}`);
			errorDetails.push({ file: relPath, message: err.message });
		}
	}

	return { indexed, skipped, errors: errorDetails.length, removed, skippedByExclude, errorDetails };
}

export { scanFiles };
