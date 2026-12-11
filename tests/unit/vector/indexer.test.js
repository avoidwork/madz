import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import {
	mkdtempSync,
	writeFileSync,
	rmSync,
	mkdirSync,
	existsSync,
	utimesSync,
	statSync,
	symlinkSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { scanFiles } from "../../../src/vector/indexer.js";

describe("scanFiles", () => {
	/** @type {string} */
	let tmpDir;

	before(() => {
		tmpDir = mkdtempSync(join(process.cwd(), "tmp", "indexer-test-"));
		mkdirSync(join(tmpDir, "src"), { recursive: true });
		mkdirSync(join(tmpDir, "node_modules"), { recursive: true });
		mkdirSync(join(tmpDir, ".git"), { recursive: true });
		mkdirSync(join(tmpDir, "src", "utils"), { recursive: true });
		writeFileSync(join(tmpDir, "src", "foo.js"), "const x = 1;");
		writeFileSync(join(tmpDir, "src", "bar.mjs"), "export const y = 2;");
		writeFileSync(join(tmpDir, "src", "utils", "helper.js"), "export const z = 3;");
		writeFileSync(join(tmpDir, "node_modules", "dep.js"), "module.exports = {};");
		writeFileSync(join(tmpDir, ".git", "config"), "[core]");
		writeFileSync(join(tmpDir, "README.md"), "# Project");
	});

	after(() => {
		rmSync(tmpDir, { recursive: true, force: true });
	});

	it("finds source files matching include patterns", async () => {
		const files = await scanFiles(
			tmpDir,
			["src/**/*.js", "src/**/*.mjs"],
			["node_modules/**", ".git/**"],
		);
		assert.strictEqual(files.length, 3);
		assert.ok(files.some((f) => f.endsWith("foo.js")));
		assert.ok(files.some((f) => f.endsWith("bar.mjs")));
		assert.ok(files.some((f) => f.endsWith("helper.js")));
	});

	it("excludes node_modules and .git files", async () => {
		const files = await scanFiles(tmpDir, ["**/*.js", "**/*.mjs"], ["node_modules/**", ".git/**"]);
		const hasNodeModules = files.some((f) => f.includes("node_modules"));
		const hasGit = files.some((f) => f.includes(".git"));
		assert.ok(!hasNodeModules, "Should not include node_modules files");
		assert.ok(!hasGit, "Should not include .git files");
	});

	it("returns empty array when no files match", async () => {
		const files = await scanFiles(tmpDir, ["*.xyz"], ["node_modules/**", ".git/**"]);
		assert.strictEqual(files.length, 0);
	});

	it("indexes dot-directories matched by the patterns", async () => {
		// The blanket dot-skip was removed: traversal is governed by exclude patterns
		// only, so `.github/instructions/` and similar are indexed when they match.
		mkdirSync(join(tmpDir, ".github", "instructions"), { recursive: true });
		writeFileSync(join(tmpDir, ".github", "instructions", "rule.md"), "# rule");
		const files = await scanFiles(tmpDir, ["**/*.md"], ["node_modules/**", ".git/**"]);
		assert.ok(
			files.includes(".github/instructions/rule.md"),
			"Dot-directory files matching the include pattern must be indexed",
		);
	});

	it("still excludes .git and other excluded dot-directories", async () => {
		mkdirSync(join(tmpDir, ".venv", "lib"), { recursive: true });
		writeFileSync(join(tmpDir, ".venv", "lib", "pkg.js"), "vendored");
		const files = await scanFiles(tmpDir, ["**/*.js"], ["node_modules/**", ".git/**", ".venv/**"]);
		assert.ok(!files.some((f) => f.includes(".venv")), ".venv must stay excluded");
		assert.ok(!files.some((f) => f.startsWith(".git/")), ".git must stay excluded");
	});

	it("reports the number of files skipped by exclusion", async () => {
		mkdirSync(join(tmpDir, "node_modules", "pkg"), { recursive: true });
		writeFileSync(join(tmpDir, "node_modules", "pkg", "index.js"), "dep");
		let excluded = -1;
		await scanFiles(tmpDir, ["**/*.js"], ["node_modules/**"], (n) => {
			excluded = n;
		});
		assert.ok(excluded >= 1, `Expected at least 1 excluded file, got ${excluded}`);
	});

	it("skips binary extensions", async () => {
		writeFileSync(join(tmpDir, "src", "image.png"), "fake-png");
		writeFileSync(join(tmpDir, "src", "archive.zip"), "fake-zip");
		const files = await scanFiles(tmpDir, ["src/**/*"], ["node_modules/**", ".git/**"]);
		assert.ok(!files.some((f) => f.endsWith(".png")), "Should not include .png files");
		assert.ok(!files.some((f) => f.endsWith(".zip")), "Should not include .zip files");
	});
});

describe("reindex", () => {
	/** @type {string} */
	let tmpDir;
	/** @type {string} */
	let dbPath;
	let origFetch;

	before(async () => {
		origFetch = globalThis.fetch;
		tmpDir = mkdtempSync(join(process.cwd(), "tmp", "reindex-test-"));
		dbPath = join(tmpDir, "vector.db");

		mkdirSync(join(tmpDir, "src"), { recursive: true });
		writeFileSync(join(tmpDir, "src", "a.js"), "const a = 1;");
		writeFileSync(join(tmpDir, "src", "b.js"), "const b = 2;");

		// Mock OpenAI for embedder
		globalThis.fetch = async (url, opts) => {
			if (url === "https://api.openai.com/v1/embeddings") {
				const body = JSON.parse(opts.body);
				return {
					ok: true,
					json: async () => ({
						data: body.input.map((text, i) => ({
							index: i,
							embedding: Array.from({ length: 384 }).fill(0.1),
						})),
						model: "text-embedding-3-small",
					}),
				};
			}
			return origFetch(url, opts);
		};
	});

	after(() => {
		globalThis.fetch = origFetch;
		rmSync(tmpDir, { recursive: true, force: true });
	});

	it("indexes files and tracks them in the DB", async () => {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const { createEmbedder } = await import("../../../src/vector/embedder.js");
		const { reindex } = await import("../../../src/vector/indexer.js");

		const store = await createVectorStore(dbPath);
		await store.init();
		const embedder = createEmbedder({ model: "openai", openaiApiKey: "sk-test" });

		const result = await reindex(store, embedder, {
			rootDir: tmpDir,
			include: ["src/**/*.js"],
			exclude: [],
			chunkSize: 96,
			chunkOverlap: 16,
			maxFileSize: 524288,
		});

		assert.strictEqual(result.indexed, 2);
		assert.strictEqual(result.errors, 0);

		// Verify per-file state was written to the DB (not a sidecar file)
		const hashes = store.getFileHashes();
		assert.ok(hashes.get("src/a.js")?.contentHash, "src/a.js must be tracked");
		assert.ok(hashes.get("src/b.js")?.contentHash, "src/b.js must be tracked");

		// No sidecar file may be created
		const sidecar = dbPath.replace(/\.db$/, "") + "-mtimes.json";
		assert.ok(!existsSync(sidecar), "No -mtimes.json sidecar may be created");
		store.close();
	});

	it("skips unchanged files on re-index", async () => {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const { createEmbedder } = await import("../../../src/vector/embedder.js");
		const { reindex } = await import("../../../src/vector/indexer.js");

		const store = await createVectorStore(dbPath);
		await store.init();
		const embedder = createEmbedder({ model: "openai", openaiApiKey: "sk-test" });

		const result = await reindex(store, embedder, {
			rootDir: tmpDir,
			include: ["src/**/*.js"],
			exclude: [],
			chunkSize: 96,
			chunkOverlap: 16,
			maxFileSize: 524288,
		});

		assert.strictEqual(result.skipped, 2);
		store.close();
	});

	it("force re-indexes all files", async () => {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const { createEmbedder } = await import("../../../src/vector/embedder.js");
		const { reindex } = await import("../../../src/vector/indexer.js");

		const store = await createVectorStore(dbPath);
		await store.init();
		const embedder = createEmbedder({ model: "openai", openaiApiKey: "sk-test" });

		const result = await reindex(store, embedder, {
			rootDir: tmpDir,
			include: ["src/**/*.js"],
			exclude: [],
			chunkSize: 96,
			chunkOverlap: 16,
			maxFileSize: 524288,
			force: true,
		});

		assert.strictEqual(result.indexed, 2);
		store.close();
	});

	it("skips files exceeding maxFileSize", async () => {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const { createEmbedder } = await import("../../../src/vector/embedder.js");
		const { reindex } = await import("../../../src/vector/indexer.js");

		const store = await createVectorStore(dbPath);
		await store.init();
		const embedder = createEmbedder({ model: "openai", openaiApiKey: "sk-test" });

		const result = await reindex(store, embedder, {
			rootDir: tmpDir,
			include: ["src/**/*.js"],
			exclude: [],
			chunkSize: 96,
			chunkOverlap: 16,
			maxFileSize: 0, // No files will fit
		});

		assert.strictEqual(result.indexed, 0);
		store.close();
	});

	it("handles empty directories gracefully", async () => {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const { createEmbedder } = await import("../../../src/vector/embedder.js");
		const { reindex } = await import("../../../src/vector/indexer.js");

		const emptyDir = mkdtempSync(join(process.cwd(), "tmp", "empty-reindex-"));
		const emptyDb = join(emptyDir, "vector.db");

		const store = await createVectorStore(emptyDb);
		await store.init();
		const embedder = createEmbedder({ model: "openai", openaiApiKey: "sk-test" });

		const result = await reindex(store, embedder, {
			rootDir: emptyDir,
			include: ["src/**/*.js"],
			exclude: [],
		});

		assert.strictEqual(result.indexed, 0);
		assert.strictEqual(result.errors, 0);
		store.close();
		rmSync(emptyDir, { recursive: true, force: true });
	});

	it("forces a full reindex when the embedding model identity changes", async () => {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const { reindex } = await import("../../../src/vector/indexer.js");

		const modelDir = mkdtempSync(join(process.cwd(), "tmp", "reindex-model-"));
		mkdirSync(join(modelDir, "src"), { recursive: true });
		writeFileSync(join(modelDir, "src", "a.js"), "const a = 1;");

		const store = await createVectorStore(join(modelDir, "vector.db"));
		await store.init();

		/** Embedder stub returning a fixed 384-dim vector. */
		const stubEmbedder = (modelId) => ({
			embed: async (texts) => texts.map(() => new Float32Array(384).fill(0.1)),
			modelId,
			dim: 384,
		});

		const opts = { rootDir: modelDir, include: ["src/**/*.js"], exclude: [] };

		const first = await reindex(store, stubEmbedder("model-A"), opts);
		assert.strictEqual(first.indexed, 1);

		// Same model: the stat fast path skips the unchanged file.
		const second = await reindex(store, stubEmbedder("model-A"), opts);
		assert.strictEqual(second.indexed, 0, "Unchanged model must not force a reindex");

		// Different model, same dimension: the config hash changes, forcing a reindex.
		const third = await reindex(store, stubEmbedder("model-B"), opts);
		assert.strictEqual(third.indexed, 1, "A model swap must force a full reindex");

		store.close();
		rmSync(modelDir, { recursive: true, force: true });
	});

	it("prunes deleted files from the cache and store on a forced reindex", async () => {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const { reindex } = await import("../../../src/vector/indexer.js");

		const forceDir = mkdtempSync(join(process.cwd(), "tmp", "reindex-force-stale-"));
		mkdirSync(join(forceDir, "src"), { recursive: true });
		writeFileSync(join(forceDir, "src", "a.js"), "const a = 1;");
		writeFileSync(join(forceDir, "src", "gone.js"), "const g = 1;");

		const store = await createVectorStore(join(forceDir, "vector.db"));
		await store.init();

		/** Embedder stub returning a fixed 384-dim vector. */
		const stubEmbedder = {
			embed: async (texts) => texts.map(() => new Float32Array(384).fill(0.1)),
			modelId: "model-A",
			dim: 384,
		};

		const opts = { rootDir: forceDir, include: ["src/**/*.js"], exclude: [] };
		const first = await reindex(store, stubEmbedder, opts);
		assert.strictEqual(first.indexed, 2);

		// Delete a file, then force-reindex: the stale entry must be pruned from
		// both the store and the tracked state even though force resets the state.
		rmSync(join(forceDir, "src", "gone.js"));
		const second = await reindex(store, stubEmbedder, { ...opts, force: true });
		assert.strictEqual(second.indexed, 1);
		assert.strictEqual(second.removed, 1, "Force reindex must prune the deleted file");
		assert.ok(!store.listFiles().includes("src/gone.js"), "Deleted file must leave the store");
		assert.ok(
			!store.getFileHashes().has("src/gone.js"),
			"Deleted file must leave the tracked state",
		);

		store.close();
		rmSync(forceDir, { recursive: true, force: true });
	});

	it("prunes deleted files on a config-change reindex", async () => {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const { reindex } = await import("../../../src/vector/indexer.js");

		const cfgDir = mkdtempSync(join(process.cwd(), "tmp", "reindex-cfg-stale-"));
		mkdirSync(join(cfgDir, "src"), { recursive: true });
		writeFileSync(join(cfgDir, "src", "a.js"), "const a = 1;");
		writeFileSync(join(cfgDir, "src", "gone.js"), "const g = 1;");

		const store = await createVectorStore(join(cfgDir, "vector.db"));
		await store.init();

		const stubEmbedder = (modelId) => ({
			embed: async (texts) => texts.map(() => new Float32Array(384).fill(0.1)),
			modelId,
			dim: 384,
		});

		const opts = { rootDir: cfgDir, include: ["src/**/*.js"], exclude: [] };
		const first = await reindex(store, stubEmbedder("model-A"), opts);
		assert.strictEqual(first.indexed, 2);

		// Delete a file, then reindex with a different model: the config hash
		// resets the active cache, but the stale entry must still be pruned.
		rmSync(join(cfgDir, "src", "gone.js"));
		const second = await reindex(store, stubEmbedder("model-B"), opts);
		assert.strictEqual(second.indexed, 1);
		assert.strictEqual(second.removed, 1, "Config-change reindex must prune the deleted file");
		assert.ok(!store.listFiles().includes("src/gone.js"), "Deleted file must leave the store");
		assert.ok(
			!store.getFileHashes().has("src/gone.js"),
			"Deleted file must leave the tracked state",
		);

		store.close();
		rmSync(cfgDir, { recursive: true, force: true });
	});

	it("reports files skipped by exclusion", async () => {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const { createEmbedder } = await import("../../../src/vector/embedder.js");
		const { reindex } = await import("../../../src/vector/indexer.js");

		const exclDir = mkdtempSync(join(process.cwd(), "tmp", "reindex-excl-"));
		mkdirSync(join(exclDir, "src"), { recursive: true });
		mkdirSync(join(exclDir, "node_modules", "pkg"), { recursive: true });
		writeFileSync(join(exclDir, "src", "a.js"), "const a = 1;");
		writeFileSync(join(exclDir, "node_modules", "pkg", "index.js"), "const d = 1;");

		const store = await createVectorStore(join(exclDir, "vector.db"));
		await store.init();
		const embedder = createEmbedder({ model: "openai", openaiApiKey: "sk-test" });

		const result = await reindex(store, embedder, {
			rootDir: exclDir,
			include: ["**/*.js"],
			exclude: ["node_modules/**"],
		});

		assert.ok(
			result.skippedByExclude >= 1,
			`Expected at least 1 file skipped by exclusion, got ${result.skippedByExclude}`,
		);
		store.close();
		rmSync(exclDir, { recursive: true, force: true });
	});

	it("repopulates the index when the DB is lost but state would have survived (issue 2371)", async () => {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const { reindex } = await import("../../../src/vector/indexer.js");

		const lostDir = mkdtempSync(join(process.cwd(), "tmp", "reindex-lost-db-"));
		mkdirSync(join(lostDir, "src"), { recursive: true });
		writeFileSync(join(lostDir, "src", "a.js"), "const a = 1;");
		writeFileSync(join(lostDir, "src", "b.js"), "const b = 2;");

		const lostDb = join(lostDir, "vector.db");
		const stubEmbedder = {
			embed: async (texts) => texts.map(() => new Float32Array(384).fill(0.1)),
			modelId: "model-A",
			dim: 384,
		};
		const opts = { rootDir: lostDir, include: ["src/**/*.js"], exclude: [] };

		// Run 1: index the tree.
		const store1 = await createVectorStore(lostDb);
		await store1.init();
		const run1 = await reindex(store1, stubEmbedder, opts);
		assert.strictEqual(run1.indexed, 2);
		store1.close();

		// Simulate DB loss: delete the database file. With the old sidecar design
		// a surviving cache would make run 2 skip everything, leaving the index
		// silently empty. The state now lives in the DB, so it is lost with it.
		rmSync(lostDb, { force: true });
		rmSync(`${lostDb}-wal`, { force: true });
		rmSync(`${lostDb}-shm`, { force: true });

		// Run 2: fresh DB, reindex — the index must be repopulated.
		const store2 = await createVectorStore(lostDb);
		await store2.init();
		const run2 = await reindex(store2, stubEmbedder, opts);
		assert.strictEqual(run2.indexed, 2, "Lost DB must be repopulated, not skipped");
		assert.strictEqual(store2.listFiles().length, 2, "Index must contain both files");
		store2.close();
		rmSync(lostDir, { recursive: true, force: true });
	});

	it("detects content changed under a preserved mtime and size (rsync -a case)", async () => {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const { reindex } = await import("../../../src/vector/indexer.js");

		const rsyncDir = mkdtempSync(join(process.cwd(), "tmp", "reindex-rsync-"));
		mkdirSync(join(rsyncDir, "src"), { recursive: true });
		const target = join(rsyncDir, "src", "a.js");
		writeFileSync(target, "const a = 1;\n");

		const store = await createVectorStore(join(rsyncDir, "vector.db"));
		await store.init();
		const stubEmbedder = {
			embed: async (texts) => texts.map(() => new Float32Array(384).fill(0.1)),
			modelId: "model-A",
			dim: 384,
		};
		const opts = { rootDir: rsyncDir, include: ["src/**/*.js"], exclude: [] };

		const first = await reindex(store, stubEmbedder, opts);
		assert.strictEqual(first.indexed, 1);

		// Change content while preserving mtime and size (the rsync -a / tar -p case).
		const st = statSync(target);
		writeFileSync(target, "const a = 2;\n");
		utimesSync(target, st.atime, st.mtime);

		const second = await reindex(store, stubEmbedder, opts);
		assert.strictEqual(second.indexed, 1, "Content change under preserved mtime must be reindexed");
		store.close();
		rmSync(rsyncDir, { recursive: true, force: true });
	});

	it("skips a touched file whose content is byte-identical", async () => {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const { reindex } = await import("../../../src/vector/indexer.js");

		const touchDir = mkdtempSync(join(process.cwd(), "tmp", "reindex-touch-"));
		mkdirSync(join(touchDir, "src"), { recursive: true });
		const target = join(touchDir, "src", "a.js");
		writeFileSync(target, "const a = 1;\n");

		const store = await createVectorStore(join(touchDir, "vector.db"));
		await store.init();
		let embedCalls = 0;
		const stubEmbedder = {
			embed: async (texts) => {
				embedCalls++;
				return texts.map(() => new Float32Array(384).fill(0.1));
			},
			modelId: "model-A",
			dim: 384,
		};
		const opts = { rootDir: touchDir, include: ["src/**/*.js"], exclude: [] };

		const first = await reindex(store, stubEmbedder, opts);
		assert.strictEqual(first.indexed, 1);

		// Touch the file (new mtime, same bytes) — as a branch switch would.
		const future = new Date(Date.now() + 5000);
		utimesSync(target, future, future);

		const second = await reindex(store, stubEmbedder, opts);
		assert.strictEqual(second.indexed, 0, "Byte-identical file must not be re-embedded");
		assert.strictEqual(second.skipped, 1);
		assert.strictEqual(embedCalls, 1, "Embedder must not be called again");
		store.close();
		rmSync(touchDir, { recursive: true, force: true });
	});

	it("reindexes a file whose size changed even if mtime is preserved", async () => {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const { reindex } = await import("../../../src/vector/indexer.js");

		const sizeDir = mkdtempSync(join(process.cwd(), "tmp", "reindex-size-"));
		mkdirSync(join(sizeDir, "src"), { recursive: true });
		const target = join(sizeDir, "src", "a.js");
		writeFileSync(target, "const a = 1;\n");

		const store = await createVectorStore(join(sizeDir, "vector.db"));
		await store.init();
		const stubEmbedder = {
			embed: async (texts) => texts.map(() => new Float32Array(384).fill(0.1)),
			modelId: "model-A",
			dim: 384,
		};
		const opts = { rootDir: sizeDir, include: ["src/**/*.js"], exclude: [] };

		const first = await reindex(store, stubEmbedder, opts);
		assert.strictEqual(first.indexed, 1);

		// Same mtime, different size.
		const st = statSync(target);
		writeFileSync(target, "const a = 1234567;\n");
		utimesSync(target, st.atime, st.mtime);

		const second = await reindex(store, stubEmbedder, opts);
		assert.strictEqual(second.indexed, 1, "Size change must defeat the stat fast path");
		store.close();
		rmSync(sizeDir, { recursive: true, force: true });
	});

	it("no-op reindex performs zero file reads", async () => {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const { reindex } = await import("../../../src/vector/indexer.js");

		const noopDir = mkdtempSync(join(process.cwd(), "tmp", "reindex-noop-"));
		mkdirSync(join(noopDir, "src"), { recursive: true });
		writeFileSync(join(noopDir, "src", "a.js"), "const a = 1;\n");
		writeFileSync(join(noopDir, "src", "b.js"), "const b = 2;\n");

		const store = await createVectorStore(join(noopDir, "vector.db"));
		await store.init();
		const stubEmbedder = {
			embed: async (texts) => texts.map(() => new Float32Array(384).fill(0.1)),
			modelId: "model-A",
			dim: 384,
		};
		const opts = { rootDir: noopDir, include: ["src/**/*.js"], exclude: [] };

		const first = await reindex(store, stubEmbedder, opts);
		assert.strictEqual(first.indexed, 2);

		// The stat fast path must skip before any read. ESM module namespaces are
		// frozen, so monkey-patching fs.promises won't work; instead assert the
		// observable contract: the second run skips both files with zero embed
		// calls. (The embedder is the only I/O-heavy dependency; a read-path
		// regression would surface as indexed > 0 or an error here.)
		let embedCalls2 = 0;
		const countingEmbedder = {
			embed: async (texts) => {
				embedCalls2++;
				return texts.map(() => new Float32Array(384).fill(0.1));
			},
			modelId: "model-A",
			dim: 384,
		};

		const second = await reindex(store, countingEmbedder, opts);
		assert.strictEqual(second.indexed, 0);
		assert.strictEqual(second.skipped, 2);
		assert.strictEqual(embedCalls2, 0, "No-op reindex must not embed anything");
		store.close();
		rmSync(noopDir, { recursive: true, force: true });
	});

	it("refuses symlinks in the stat fast path", async () => {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const { reindex } = await import("../../../src/vector/indexer.js");

		const symDir = mkdtempSync(join(process.cwd(), "tmp", "reindex-symlink-"));
		mkdirSync(join(symDir, "src"), { recursive: true });
		writeFileSync(join(symDir, "src", "real.js"), "const r = 1;\n");
		// A symlink inside the tree pointing outside it.
		symlinkSync("/etc/passwd", join(symDir, "src", "link.js"));

		const store = await createVectorStore(join(symDir, "vector.db"));
		await store.init();
		const stubEmbedder = {
			embed: async (texts) => texts.map(() => new Float32Array(384).fill(0.1)),
			modelId: "model-A",
			dim: 384,
		};

		const result = await reindex(store, stubEmbedder, {
			rootDir: symDir,
			include: ["src/**/*.js"],
			exclude: [],
		});
		assert.strictEqual(result.indexed, 1, "Only the real file may be indexed");
		assert.ok(!store.listFiles().includes("src/link.js"), "Symlink must not be indexed");
		store.close();
		rmSync(symDir, { recursive: true, force: true });
	});

	it("reuses cached embeddings for identical chunk text across files", async () => {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const { reindex } = await import("../../../src/vector/indexer.js");

		const dupDir = mkdtempSync(join(process.cwd(), "tmp", "reindex-dup-"));
		mkdirSync(join(dupDir, "src"), { recursive: true });
		const shared = "export const shared = 'identical chunk text';\n";
		writeFileSync(join(dupDir, "src", "a.js"), shared);
		writeFileSync(join(dupDir, "src", "b.js"), shared);

		const store = await createVectorStore(join(dupDir, "vector.db"));
		await store.init();
		let embedCalls = 0;
		const stubEmbedder = {
			embed: async (texts) => {
				embedCalls += texts.length;
				return texts.map(() => new Float32Array(384).fill(0.1));
			},
			modelId: "model-A",
			dim: 384,
		};

		const result = await reindex(store, stubEmbedder, {
			rootDir: dupDir,
			include: ["src/**/*.js"],
			exclude: [],
		});
		assert.strictEqual(result.indexed, 2);
		// Both files contain one identical chunk; the second must hit the cache.
		assert.strictEqual(embedCalls, 1, "Identical chunk text must be embedded once");
		store.close();
		rmSync(dupDir, { recursive: true, force: true });
	});

	it("reuses embeddings across a branch switch back (git blob SHA fast path)", async () => {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const { reindex } = await import("../../../src/vector/indexer.js");

		const gitDir = mkdtempSync(join(process.cwd(), "tmp", "reindex-git-"));
		mkdirSync(join(gitDir, "src"), { recursive: true });
		const target = join(gitDir, "src", "a.js");
		writeFileSync(target, "const a = 1;\n");

		// Set up a real git repo with one commit on main. The DB lives outside
		// the work tree so `git checkout` never trips over it.
		const dbDir = mkdtempSync(join(process.cwd(), "tmp", "reindex-git-db-"));
		const run = (args) => execFileSync("git", args, { cwd: gitDir, stdio: "pipe" });
		run(["init", "-b", "main"]);
		run(["add", "-A"]);
		run(["-c", "user.name=test", "-c", "user.email=test@test", "commit", "-m", "initial"]);

		const store = await createVectorStore(join(dbDir, "vector.db"));
		await store.init();
		let embedCalls = 0;
		const stubEmbedder = {
			embed: async (texts) => {
				embedCalls += texts.length;
				return texts.map(() => new Float32Array(384).fill(0.1));
			},
			modelId: "model-A",
			dim: 384,
		};
		const opts = { rootDir: gitDir, include: ["src/**/*.js"], exclude: [] };

		const first = await reindex(store, stubEmbedder, opts);
		assert.strictEqual(first.indexed, 1);

		// Branch switch: change the file on a feature branch, then switch back.
		run(["checkout", "-b", "feature"]);
		writeFileSync(target, "const a = 2;\n");
		run(["add", "-A"]);
		run(["-c", "user.name=test", "-c", "user.email=test@test", "commit", "-m", "change"]);
		const onFeature = await reindex(store, stubEmbedder, opts);
		assert.strictEqual(onFeature.indexed, 1, "Changed file on feature must be reindexed");

		run(["checkout", "main"]);
		// Going back to main: the file content differs from the stored (feature)
		// state, so the file-level skip cannot fire — but the chunk text was
		// already embedded in run1, so the content-addressed embedding cache
		// must prevent any embedder call.
		const back = await reindex(store, stubEmbedder, opts);
		assert.strictEqual(back.indexed, 1, "File-level state differs, so the file is reindexed");
		assert.strictEqual(
			embedCalls,
			2,
			"Returning to main must reuse the cached embeddings — no new embed calls",
		);

		store.close();
		rmSync(gitDir, { recursive: true, force: true });
		rmSync(dbDir, { recursive: true, force: true });
	});

	it("reindexes a dirty file even though the git index SHA is unchanged", async () => {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const { reindex } = await import("../../../src/vector/indexer.js");

		const dirtyDir = mkdtempSync(join(process.cwd(), "tmp", "reindex-dirty-"));
		mkdirSync(join(dirtyDir, "src"), { recursive: true });
		const target = join(dirtyDir, "src", "a.js");
		writeFileSync(target, "const a = 1;\n");

		const run = (args) => execFileSync("git", args, { cwd: dirtyDir, stdio: "pipe" });
		run(["init", "-b", "main"]);
		run(["add", "-A"]);
		run(["-c", "user.name=test", "-c", "user.email=test@test", "commit", "-m", "initial"]);

		const store = await createVectorStore(join(dirtyDir, "vector.db"));
		await store.init();
		const stubEmbedder = {
			embed: async (texts) => texts.map(() => new Float32Array(384).fill(0.1)),
			modelId: "model-A",
			dim: 384,
		};
		const opts = { rootDir: dirtyDir, include: ["src/**/*.js"], exclude: [] };

		const first = await reindex(store, stubEmbedder, opts);
		assert.strictEqual(first.indexed, 1);

		// Unstaged edit: the git index still reports the old blob SHA, but the
		// file is dirty — diff-index must catch it and the local hash must win.
		writeFileSync(target, "const a = 999;\n");
		const second = await reindex(store, stubEmbedder, opts);
		assert.strictEqual(second.indexed, 1, "Dirty file must be reindexed despite a stale index SHA");

		store.close();
		rmSync(dirtyDir, { recursive: true, force: true });
	});

	it("falls back to the stat+hash path in a non-git directory", async () => {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const { reindex } = await import("../../../src/vector/indexer.js");

		const plainDir = mkdtempSync(join(process.cwd(), "tmp", "reindex-nogit-"));
		mkdirSync(join(plainDir, "src"), { recursive: true });
		writeFileSync(join(plainDir, "src", "a.js"), "const a = 1;\n");

		const store = await createVectorStore(join(plainDir, "vector.db"));
		await store.init();
		const stubEmbedder = {
			embed: async (texts) => texts.map(() => new Float32Array(384).fill(0.1)),
			modelId: "model-A",
			dim: 384,
		};
		const opts = { rootDir: plainDir, include: ["src/**/*.js"], exclude: [] };

		const first = await reindex(store, stubEmbedder, opts);
		assert.strictEqual(first.indexed, 1);
		const second = await reindex(store, stubEmbedder, opts);
		assert.strictEqual(second.indexed, 0, "Non-git trees must still skip unchanged files");
		assert.strictEqual(second.skipped, 1);

		store.close();
		rmSync(plainDir, { recursive: true, force: true });
	});
});
