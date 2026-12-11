import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { mkdtempSync, writeFileSync, rmSync, mkdirSync, readFileSync } from "node:fs";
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

	it("indexes files and stores mtime cache", async () => {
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
		store.close();

		// Verify mtime cache was written
		const mtimePath = dbPath.replace(/\.db$/, "") + "-mtimes.json";
		const mtimeCache = JSON.parse(readFileSync(mtimePath, "utf-8"));
		assert.ok(mtimeCache["src/a.js"] !== undefined);
		assert.ok(mtimeCache["src/b.js"] !== undefined);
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

		// Same model: the mtime cache skips the unchanged file.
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
		// both the store and the mtime cache even though force resets the cache.
		rmSync(join(forceDir, "src", "gone.js"));
		const second = await reindex(store, stubEmbedder, { ...opts, force: true });
		assert.strictEqual(second.indexed, 1);
		assert.strictEqual(second.removed, 1, "Force reindex must prune the deleted file");
		assert.ok(!store.listFiles().includes("src/gone.js"), "Deleted file must leave the store");

		const mtimePath = join(forceDir, "vector-mtimes.json");
		const cache = JSON.parse(readFileSync(mtimePath, "utf-8"));
		assert.ok(cache["src/gone.js"] === undefined, "Deleted file must leave the mtime cache");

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

		const cache = JSON.parse(readFileSync(join(cfgDir, "vector-mtimes.json"), "utf-8"));
		assert.ok(cache["src/gone.js"] === undefined, "Deleted file must leave the mtime cache");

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
});
