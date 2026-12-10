import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { loadConfig } from "../../../src/config/loader.js";

describe("searchCode tool", () => {
	let origFetch;
	let tmpDir;
	let dbPath;

	before(() => {
		origFetch = globalThis.fetch;
		tmpDir = mkdtempSync(join(process.cwd(), "tmp", "codesearch-"));
		dbPath = join(tmpDir, "vector.db");

		// Mock OpenAI embedding API before any module imports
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
			return origFetch ? origFetch(url, opts) : fetch(url, opts);
		};
	});

	after(() => {
		globalThis.fetch = origFetch;
		if (tmpDir) {
			rmSync(tmpDir, { recursive: true, force: true });
		}
	});

	async function seedData(path) {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const store = await createVectorStore(path);
		await store.init();
		store.insertChunks([
			{
				filePath: "src/foo.js",
				lineStart: 1,
				lineEnd: 10,
				content: "function hello() { return 42; }",
				embedding: new Float32Array(384).fill(0.1),
			},
			{
				filePath: "src/bar.js",
				lineStart: 20,
				lineEnd: 30,
				content: 'function goodbye() { return "bye"; }',
				embedding: new Float32Array(384).fill(0.5),
			},
		]);
		store.close();
	}

	it("returns unknown project error when project not found", async () => {
		const { searchCodeImpl } = await import("../../../src/tools/code/searchCode.js");
		const result = await searchCodeImpl(
			{ query: "hello", topK: 5, project: "nonexistent" },
			{ vector: { projects: { madz: { dbPath } } }, openaiApiKey: "test-key" },
		);
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes('Unknown project "nonexistent"'), `Got: ${result.error}`);
	});

	it("resolves a relative dbPath against config.cwd, not process.cwd()", async () => {
		const { searchCodeImpl } = await import("../../../src/tools/code/searchCode.js");
		const relDb = join(tmpDir, "relative.db");
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const seed = await createVectorStore(relDb, { fulltext: true });
		await seed.init();
		seed.insertChunks([
			{
				filePath: "src/hello.js",
				lineStart: 1,
				lineEnd: 10,
				content: "function hello() { return 42; }",
				embedding: new Float32Array(384).fill(0.1),
			},
		]);
		seed.close();
		const originalCwd = process.cwd();

		// The TUI chdirs into a project directory; the database path must not follow it.
		process.chdir(tmpdir());
		let result;
		try {
			result = await searchCodeImpl(
				{ query: "hello", topK: 5, mode: "fulltext" },
				{
					vector: {
						projects: { test: { dbPath: relative(loadConfig().cwd, relDb), fulltext: true } },
					},
				},
			);
		} finally {
			process.chdir(originalCwd);
		}

		assert.strictEqual(result.ok, true, `Got: ${JSON.stringify(result)}`);
	});

	it("returns unknown project error when no projects configured", async () => {
		const { searchCodeImpl } = await import("../../../src/tools/code/searchCode.js");
		const result = await searchCodeImpl(
			{ query: "hello", topK: 5 },
			{ vector: { projects: {} }, openaiApiKey: "test-key" },
		);
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("none configured"), `Got: ${result.error}`);
	});

	it("returns no matching code error when index is empty", async () => {
		const { searchCodeImpl } = await import("../../../src/tools/code/searchCode.js");
		const emptyDb = join(tmpDir, "empty.db");
		const result = await searchCodeImpl(
			{ query: "hello", topK: 5 },
			{
				vector: { projects: { test: { dbPath: emptyDb } }, model: "openai" },
				openaiApiKey: "test-key",
			},
		);
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("No matching code found"), `Got: ${result.error}`);
	});

	it("returns structured results from indexed data", async () => {
		await seedData(dbPath);
		const { searchCodeImpl } = await import("../../../src/tools/code/searchCode.js");
		const result = await searchCodeImpl(
			{ query: "hello", topK: 5 },
			{
				vector: { projects: { test: { dbPath } }, model: "openai" },
				openaiApiKey: "test-key",
			},
		);
		assert.strictEqual(result.ok, true);
		assert.ok(Array.isArray(result.results), "results should be an array");
		assert.strictEqual(result.count, result.results.length);
		const paths = result.results.map((r) => r.filePath);
		assert.ok(paths.includes("src/foo.js"), `Got: ${JSON.stringify(paths)}`);
		assert.ok(
			result.results.every((r) => typeof r.score === "number"),
			"score should be numeric",
		);
	});

	it("filters results by fileFilter", async () => {
		const { searchCodeImpl } = await import("../../../src/tools/code/searchCode.js");
		const result = await searchCodeImpl(
			{ query: "hello", topK: 5, fileFilter: "src/foo*" },
			{
				vector: { projects: { test: { dbPath } }, model: "openai" },
				openaiApiKey: "test-key",
			},
		);
		assert.strictEqual(result.ok, true);
		const paths = result.results.map((r) => r.filePath);
		assert.ok(paths.includes("src/foo.js"), `Got: ${JSON.stringify(paths)}`);
		assert.ok(!paths.includes("src/bar.js"), `Got: ${JSON.stringify(paths)}`);
	});

	it("returns no results error when fileFilter excludes everything", async () => {
		const { searchCodeImpl } = await import("../../../src/tools/code/searchCode.js");
		const result = await searchCodeImpl(
			{ query: "hello", topK: 5, fileFilter: "nonexistent/*" },
			{
				vector: { projects: { test: { dbPath } }, model: "openai" },
				openaiApiKey: "test-key",
			},
		);
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("No results matching filter"), `Got: ${result.error}`);
	});

	it("treats regex metacharacters in fileFilter as literals", async () => {
		const { searchCodeImpl } = await import("../../../src/tools/code/searchCode.js");
		// A fileFilter with regex metacharacters must not throw or match unexpectedly.
		const result = await searchCodeImpl(
			{ query: "hello", topK: 5, fileFilter: "src/foo(bar" },
			{
				vector: { projects: { test: { dbPath } }, model: "openai" },
				openaiApiKey: "test-key",
			},
		);
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("No results matching filter"), `Got: ${result.error}`);
	});

	it("uses first project as default when no project specified", async () => {
		const { searchCodeImpl } = await import("../../../src/tools/code/searchCode.js");
		const result = await searchCodeImpl(
			{ query: "hello", topK: 5 },
			{
				vector: { projects: { test: { dbPath } }, model: "openai" },
				openaiApiKey: "test-key",
			},
		);
		assert.strictEqual(result.ok, true);
		const paths = result.results.map((r) => r.filePath);
		assert.ok(paths.includes("src/foo.js"), `Got: ${JSON.stringify(paths)}`);
	});

	it("handles store open failure gracefully", async () => {
		const { searchCodeImpl } = await import("../../../src/tools/code/searchCode.js");
		const result = await searchCodeImpl(
			{ query: "hello", topK: 5 },
			{
				vector: { projects: { test: { dbPath: "/nonexistent/dir/db.sqlite" } }, model: "openai" },
				openaiApiKey: "test-key",
			},
		);
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("Failed to open vector store"), `Got: ${result.error}`);
	});

	it("handles embed failure gracefully", async () => {
		const { searchCodeImpl } = await import("../../../src/tools/code/searchCode.js");
		const result = await searchCodeImpl(
			{ query: "hello", topK: 5 },
			{
				vector: { projects: { test: { dbPath } }, model: "openai" },
				// No openaiApiKey — will fail
			},
		);
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("Failed to embed query"), `Got: ${result.error}`);
	});

	it("fulltext mode returns FTS results with rank", async () => {
		// Seed with fulltext-enabled store
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const ftsDb = join(tmpDir, "fts-test.db");
		const ftsStore = await createVectorStore(ftsDb, { fulltext: true });
		await ftsStore.init();
		ftsStore.insertChunks([
			{
				filePath: "src/hello.js",
				lineStart: 1,
				lineEnd: 10,
				content: "function hello() { return 42; }",
				embedding: new Float32Array(384).fill(0.1),
			},
			{
				filePath: "src/debian.js",
				lineStart: 1,
				lineEnd: 5,
				content: "const debian = require('debian');",
				embedding: new Float32Array(384).fill(0.5),
			},
		]);
		ftsStore.close();

		const { searchCodeImpl } = await import("../../../src/tools/code/searchCode.js");
		const result = await searchCodeImpl(
			{ query: "debian", topK: 5, mode: "fulltext" },
			{
				vector: { projects: { test: { dbPath: ftsDb, fulltext: true } }, model: "openai" },
				openaiApiKey: "test-key",
			},
		);
		assert.strictEqual(result.ok, true);
		const paths = result.results.map((r) => r.filePath);
		assert.ok(paths.includes("src/debian.js"), `Got: ${JSON.stringify(paths)}`);
		assert.ok(
			result.results.every((r) => typeof r.score === "number"),
			"score should be numeric",
		);
		assert.ok(
			result.results.every((r) => r.source === "fulltext"),
			"source should be fulltext",
		);
	});

	it("vector mode returns structured results with distance score", async () => {
		const { searchCodeImpl } = await import("../../../src/tools/code/searchCode.js");
		const result = await searchCodeImpl(
			{ query: "hello", topK: 5, mode: "vector" },
			{
				vector: { projects: { test: { dbPath } }, model: "openai" },
				openaiApiKey: "test-key",
			},
		);
		assert.strictEqual(result.ok, true);
		const paths = result.results.map((r) => r.filePath);
		assert.ok(paths.includes("src/foo.js"), `Got: ${JSON.stringify(paths)}`);
		assert.ok(
			result.results.every((r) => typeof r.score === "number"),
			"score should be numeric",
		);
		assert.ok(
			result.results.every((r) => r.source === "vector"),
			"source should be vector",
		);
	});

	it("hybrid mode returns combined results with source annotation", async () => {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const hybridDb = join(tmpDir, "hybrid-test.db");
		const hybridStore = await createVectorStore(hybridDb, { fulltext: true });
		await hybridStore.init();
		hybridStore.insertChunks([
			{
				filePath: "src/hello.js",
				lineStart: 1,
				lineEnd: 10,
				content: "function hello() { return 42; }",
				embedding: new Float32Array(384).fill(0.1),
			},
			{
				filePath: "src/debian.js",
				lineStart: 1,
				lineEnd: 5,
				content: "const debian = require('debian');",
				embedding: new Float32Array(384).fill(0.9),
			},
		]);
		hybridStore.close();

		const { searchCodeImpl } = await import("../../../src/tools/code/searchCode.js");
		const result = await searchCodeImpl(
			{ query: "debian", topK: 5, mode: "hybrid" },
			{
				vector: { projects: { test: { dbPath: hybridDb, fulltext: true } }, model: "openai" },
				openaiApiKey: "test-key",
			},
		);
		assert.strictEqual(result.ok, true);
		assert.ok(
			result.results.every((r) => typeof r.source === "string"),
			"source should be present",
		);
	});

	it("returns a comparable score in every mode", async () => {
		const { createVectorStore } = await import("../../../src/vector/store.js");
		const scoreDb = join(tmpDir, "scores.db");
		const scoreStore = await createVectorStore(scoreDb, { fulltext: true });
		await scoreStore.init();

		const vec = new Float32Array(384).fill(0.1);
		scoreStore.insertChunks([
			{
				filePath: "both.js",
				lineStart: 1,
				lineEnd: 5,
				content: "parseConfig reads the config file",
				embedding: vec,
			},
			{
				filePath: "fts-only.js",
				lineStart: 1,
				lineEnd: 5,
				content: "parseConfig parses configuration",
				embedding: new Float32Array(384).fill(0.9),
			},
		]);
		scoreStore.close();

		const { searchCodeImpl } = await import("../../../src/tools/code/searchCode.js");
		const opts = {
			vector: { projects: { test: { dbPath: scoreDb, fulltext: true } }, model: "openai" },
			openaiApiKey: "test-key",
		};

		// Hybrid: score is the fused RRF value, monotonically non-increasing.
		const hybrid = await searchCodeImpl({ query: "parseConfig", topK: 5, mode: "hybrid" }, opts);
		assert.strictEqual(hybrid.ok, true);
		for (const r of hybrid.results) {
			assert.ok(typeof r.score === "number", "hybrid rows must carry a numeric score");
		}
		for (let i = 1; i < hybrid.results.length; i++) {
			assert.ok(
				hybrid.results[i].score <= hybrid.results[i - 1].score,
				"hybrid scores must be monotonically non-increasing",
			);
		}

		// Vector: score is the cosine distance (lower is better).
		const vector = await searchCodeImpl({ query: "parseConfig", topK: 5, mode: "vector" }, opts);
		assert.strictEqual(vector.ok, true);
		for (const r of vector.results) {
			assert.ok(typeof r.score === "number", "vector rows must carry a numeric score");
		}
		// Ascending: the closest match comes first.
		for (let i = 1; i < vector.results.length; i++) {
			assert.ok(
				vector.results[i].score >= vector.results[i - 1].score,
				"vector distances must be ascending",
			);
		}

		// Fulltext: score is the bm25 rank (lower is better).
		const fulltext = await searchCodeImpl(
			{ query: "parseConfig", topK: 5, mode: "fulltext" },
			opts,
		);
		assert.strictEqual(fulltext.ok, true);
		for (const r of fulltext.results) {
			assert.ok(typeof r.score === "number", "fulltext rows must carry a numeric score");
		}
	});

	it("documents the score direction per mode in the schema", async () => {
		const { z } = await import("zod");
		const { CodeSearchSchema } = await import("../../../src/tools/code/searchCode.js");
		const json = z.toJSONSchema(CodeSearchSchema);
		const desc = (json.properties?.mode?.description ?? "").toLowerCase();
		assert.ok(desc.length > 0, "mode description should be present");
		assert.ok(desc.includes("higher"), "Schema must state that higher is better for the RRF score");
		assert.ok(
			desc.includes("lower"),
			"Schema must state that lower is better for distance and rank",
		);
	});
});
