import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Build a fake compiled agent for the engine factory test.
 * @returns {Object} The fake agent
 */
function makeFakeAgent() {
	return {
		getState: async () => ({ values: { messages: [] } }),
		updateState: async () => {},
		compactContext: async () => ({}),
		stream: async function* () {
			yield ["end", "values", { done: true }];
		},
	};
}

describe("engine factory", () => {
	let dir;
	let createEngine;
	let _resetEngine;
	let bootCount;

	before(async () => {
		dir = await mkdtemp(join(tmpdir(), "madz-factory-"));
		({ createEngine, _resetEngine } = await import("../../../src/engine/index.js"));
	});

	after(async () => {
		await rm(dir, { recursive: true, force: true });
	});

	/**
	 * Boot an engine against the temp cwd with a fresh fake agent, injected
	 * through the `createOrchestrator` option so no module mocking is needed.
	 * @returns {Promise<Object>} The engine capability object
	 */
	async function bootEngine() {
		return createEngine({
			createOrchestrator: async () => {
				bootCount += 1;
				return {
					agent: makeFakeAgent(),
					model: {},
					systemPrompt: "",
					mcpAdapters: [],
					contextLength: 1000,
				};
			},
			config: {
				cwd: dir,
				appPath: dir,
				providers: { openai: { model: "gpt-4o" } },
				memory: {
					sessionsDir: "memory/sessions/",
					toolsDir: "memory/tools/",
					screenshotsDir: "memory/screenshots/",
					contextDir: "memory/context/",
					checkpointsDir: "memory/checkpoints/",
				},
				api: { downloadsDir: "downloads/" },
				loopDetection: { enabled: false },
			},
		});
	}

	it("repeated initialization shares one run and returns the same capability object", async () => {
		_resetEngine();
		bootCount = 0;
		const first = await bootEngine();
		const second = await bootEngine();
		const third = await bootEngine();
		assert.strictEqual(first, second);
		assert.strictEqual(second, third);
		// The orchestrator body ran exactly once across all three calls.
		assert.strictEqual(bootCount, 1);
		// The capability surface is present.
		for (const method of [
			"dispatch",
			"resume",
			"abort",
			"switchProvider",
			"compactContext",
			"getContextMessages",
			"resetThreadState",
			"listSessions",
			"saveCurrentSession",
			"shutdown",
		]) {
			assert.strictEqual(typeof first[method], "function", `missing ${method}`);
		}
	});

	it("returns the same in-flight promise when called concurrently", async () => {
		_resetEngine();
		bootCount = 0;
		const [a, b] = await Promise.all([bootEngine(), bootEngine()]);
		assert.strictEqual(a, b);
		assert.strictEqual(bootCount, 1);
	});
});
