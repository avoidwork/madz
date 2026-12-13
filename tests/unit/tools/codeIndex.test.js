import { describe, it, before, after, mock } from "node:test";
import assert from "node:assert";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { loadConfig } from "../../../src/config/loader.js";

describe("indexCode worker", () => {
	let origFetch;
	let tmpDir;

	before(() => {
		origFetch = globalThis.fetch;
		tmpDir = mkdtempSync(join(process.cwd(), "tmp", "codeindex-worker-"));
		mkdirSync(join(tmpDir, "src"), { recursive: true });
		writeFileSync(join(tmpDir, "src", "a.js"), "const a = 1;");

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

	it("creates store and embedder internally and runs reindex", async () => {
		const { default: indexWorker } = await import("../../../src/vector/indexerWorker.js");
		const result = await indexWorker({
			dbPath: join(tmpDir, "vector.db"),
			rootDir: tmpDir,
			include: ["src/**/*.js"],
			exclude: [],
			chunkSize: 96,
			chunkOverlap: 16,
			maxFileSize: 524288,
			force: false,
			model: "openai",
			openaiApiKey: "sk-test",
			fulltext: false,
		});

		assert.strictEqual(result.indexed, 1);
		assert.strictEqual(result.errors, 0);
	});

	it("applies defaults when config fields are omitted", async () => {
		const { default: indexWorker } = await import("../../../src/vector/indexerWorker.js");
		const result = await indexWorker({
			dbPath: join(tmpDir, "defaults.db"),
			rootDir: tmpDir,
			include: ["src/**/*.js"],
			exclude: [],
			model: "openai",
			openaiApiKey: "sk-test",
		});

		assert.strictEqual(result.indexed, 1);
		assert.strictEqual(result.errors, 0);
	});
});

describe("indexCode tool", () => {
	let pool;

	before(async () => {
		const mod = await import("../../../src/tools/code/indexCode.js");
		pool = mod.pool;
	});

	after(async () => {
		mock.restoreAll();
		await pool.destroy();
	});

	it("returns error when no projects configured", async () => {
		const { indexCodeImpl } = await import("../../../src/tools/code/indexCode.js");
		const result = await indexCodeImpl({}, { vector: { projects: {} } });
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("No vector projects configured"), `Got: ${result.error}`);
	});

	it("returns per-project error when project not found", async () => {
		const { indexCodeImpl } = await import("../../../src/tools/code/indexCode.js");
		const result = await indexCodeImpl(
			{ project: "nonexistent" },
			{ vector: { projects: { madz: { dbPath: "/tmp/test.db" } } } },
		);
		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.results.length, 1);
		assert.strictEqual(result.results[0].name, "nonexistent");
		assert.ok(
			result.results[0].error.includes('Project "nonexistent" not found'),
			`Got: ${result.results[0].error}`,
		);
	});

	it("dispatches project config to the pool and returns structured results", async () => {
		const { indexCodeImpl } = await import("../../../src/tools/code/indexCode.js");
		let dispatched;
		mock.method(pool, "run", async (task) => {
			dispatched = task;
			return { indexed: 2, skipped: 1, errors: 0 };
		});

		const result = await indexCodeImpl(
			{ project: "madz" },
			{ vector: { projects: { madz: { dbPath: "/tmp/test.db", rootDir: "/tmp" } } } },
		);

		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.results.length, 1);
		// The result now carries the indexer's full breakdown plus elapsed time.
		assert.strictEqual(result.results[0].name, "madz");
		assert.strictEqual(result.results[0].indexed, 2);
		assert.strictEqual(result.results[0].skipped, 1);
		assert.strictEqual(result.results[0].errors, 0);
		assert.strictEqual(result.results[0].removed, 0);
		assert.strictEqual(result.results[0].skippedByExclude, 0);
		assert.ok(typeof result.results[0].elapsedMs === "number", "elapsedMs should be reported");
		assert.ok(dispatched, "pool.run should have been called");
		assert.strictEqual(dispatched.dbPath, "/tmp/test.db");
		assert.strictEqual(dispatched.rootDir, "/tmp");
		assert.strictEqual(dispatched.force, false);
		assert.strictEqual(dispatched.tokenBudget, 384);
		assert.strictEqual(dispatched.tokenOverlap, 32);
	});

	it("passes the canonical default include/exclude when project omits them", async () => {
		const { indexCodeImpl } = await import("../../../src/tools/code/indexCode.js");
		const { DEFAULT_INCLUDE, DEFAULT_EXCLUDE } = await import("../../../src/vector/fileFilters.js");
		let dispatched;
		mock.method(pool, "run", async (task) => {
			dispatched = task;
			return { indexed: 0, skipped: 0, errors: 0 };
		});

		await indexCodeImpl(
			{ project: "madz" },
			{ vector: { projects: { madz: { dbPath: "/tmp/test.db" } } } },
		);

		assert.deepStrictEqual(dispatched.include, DEFAULT_INCLUDE);
		assert.deepStrictEqual(dispatched.exclude, DEFAULT_EXCLUDE);
	});

	it("resolves relative dbPath and rootDir against config.cwd, not process.cwd()", async () => {
		const { indexCodeImpl } = await import("../../../src/tools/code/indexCode.js");
		const originalCwd = process.cwd();
		let dispatched;
		mock.method(pool, "run", async (task) => {
			dispatched = task;
			return { indexed: 0, skipped: 0, errors: 0 };
		});

		// The TUI chdirs into a project directory; paths must not follow it.
		process.chdir(tmpdir());
		try {
			await indexCodeImpl(
				{ project: "madz" },
				{ vector: { projects: { madz: { dbPath: "memory/v.db", rootDir: "src" } } } },
			);
		} finally {
			process.chdir(originalCwd);
		}

		const { cwd } = loadConfig();
		assert.strictEqual(dispatched.dbPath, resolve(cwd, "memory/v.db"));
		assert.strictEqual(dispatched.rootDir, resolve(cwd, "src"));
	});

	it("defaults rootDir to config.cwd when omitted", async () => {
		const { indexCodeImpl } = await import("../../../src/tools/code/indexCode.js");
		let dispatched;
		mock.method(pool, "run", async (task) => {
			dispatched = task;
			return { indexed: 0, skipped: 0, errors: 0 };
		});

		await indexCodeImpl(
			{ project: "madz" },
			{ vector: { projects: { madz: { dbPath: "/tmp/test.db" } } } },
		);

		assert.strictEqual(dispatched.rootDir, resolve(loadConfig().cwd));
	});

	it("passes force flag through to the pool", async () => {
		const { indexCodeImpl } = await import("../../../src/tools/code/indexCode.js");
		let dispatched;
		mock.method(pool, "run", async (task) => {
			dispatched = task;
			return { indexed: 0, skipped: 0, errors: 0 };
		});

		await indexCodeImpl(
			{ project: "madz", force: true },
			{ vector: { projects: { madz: { dbPath: "/tmp/test.db" } } } },
		);

		assert.strictEqual(dispatched.force, true);
	});

	it("handles pool errors gracefully as per-project error", async () => {
		const { indexCodeImpl } = await import("../../../src/tools/code/indexCode.js");
		mock.method(pool, "run", async () => {
			throw new Error("worker crashed");
		});

		const result = await indexCodeImpl(
			{ project: "madz" },
			{ vector: { projects: { madz: { dbPath: "/tmp/test.db" } } } },
		);

		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.results.length, 1);
		assert.strictEqual(result.results[0].name, "madz");
		assert.strictEqual(result.results[0].error, "worker crashed");
	});

	it("indexes all projects when no project specified", async () => {
		const { indexCodeImpl } = await import("../../../src/tools/code/indexCode.js");
		const calls = [];
		mock.method(pool, "run", async (task) => {
			calls.push(task);
			return { indexed: 1, skipped: 0, errors: 0 };
		});

		const result = await indexCodeImpl(
			{},
			{
				vector: {
					projects: {
						madz: { dbPath: "/tmp/madz.db" },
						other: { dbPath: "/tmp/other.db" },
					},
				},
			},
		);

		assert.strictEqual(result.ok, true);
		assert.strictEqual(calls.length, 2);
		assert.strictEqual(result.results.length, 2);
		assert.strictEqual(result.results[0].name, "madz");
		assert.strictEqual(result.results[0].indexed, 1);
		assert.strictEqual(result.results[1].name, "other");
		assert.strictEqual(result.results[1].indexed, 1);
	});

	it("indexes projects concurrently rather than sequentially", async () => {
		const { indexCodeImpl } = await import("../../../src/tools/code/indexCode.js");
		let inFlight = 0;
		let maxInFlight = 0;
		mock.method(pool, "run", async () => {
			inFlight++;
			maxInFlight = Math.max(maxInFlight, inFlight);
			// Yield so a sequential implementation would never overlap.
			await new Promise((r) => setTimeout(r, 20));
			inFlight--;
			return { indexed: 1, skipped: 0, errors: 0 };
		});

		await indexCodeImpl(
			{},
			{
				vector: {
					projects: {
						a: { dbPath: "/tmp/a.db" },
						b: { dbPath: "/tmp/b.db" },
						c: { dbPath: "/tmp/c.db" },
					},
				},
			},
		);

		assert.ok(
			maxInFlight > 1,
			`Expected concurrent pool runs, observed max ${maxInFlight} in flight`,
		);
	});

	it("one failing project does not block the others", async () => {
		const { indexCodeImpl } = await import("../../../src/tools/code/indexCode.js");
		mock.method(pool, "run", async (task) => {
			if (task.dbPath === "/tmp/bad.db") throw new Error("boom");
			return { indexed: 1, skipped: 0, errors: 0 };
		});

		const result = await indexCodeImpl(
			{},
			{
				vector: {
					projects: {
						good: { dbPath: "/tmp/good.db" },
						bad: { dbPath: "/tmp/bad.db" },
					},
				},
			},
		);

		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.results.length, 2);
		const good = result.results.find((r) => r.name === "good");
		const bad = result.results.find((r) => r.name === "bad");
		assert.strictEqual(good.indexed, 1);
		assert.strictEqual(bad.error, "boom");
	});
});
