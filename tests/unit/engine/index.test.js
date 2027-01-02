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

describe("engine factory headless boot", () => {
	let dir;
	let createEngine;

	before(async () => {
		dir = await mkdtemp(join(tmpdir(), "madz-index-"));
		({ createEngine } = await import("../../../src/engine/index.js"));
	});

	after(async () => {
		await rm(dir, { recursive: true, force: true });
	});

	/**
	 * Boot an engine headless against the temp cwd with a fresh fake agent,
	 * injected through the `createOrchestrator` option so no module mocking
	 * is needed. The factory is a process-wide memoized singleton, so a fresh
	 * engine per test requires the `reset` option.
	 * @returns {Promise<Object>} The engine capability object
	 */
	async function bootEngine() {
		return createEngine({
			reset: true,
			createOrchestrator: async () => ({
				agent: makeFakeAgent(),
				model: {},
				systemPrompt: "",
				mcpAdapters: [],
				contextLength: 1000,
			}),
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

	it("boots the engine headless without a frontend and returns without error", async () => {
		const engine = await bootEngine();
		assert.ok(engine, "createEngine() should resolve to a capability object");
		await engine.shutdown();
	});

	it("exposes the full turn-lifecycle capability surface", async () => {
		const engine = await bootEngine();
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
			assert.strictEqual(typeof engine[method], "function", `missing ${method}`);
		}
		await engine.shutdown();
	});

	it("exposes the introspection bindings", async () => {
		const engine = await bootEngine();
		for (const binding of [
			"config",
			"registry",
			"sessionState",
			"checkpointer",
			"model",
			"systemPrompt",
			"contextLength",
		]) {
			assert.ok(binding in engine, `missing introspection binding ${binding}`);
		}
		assert.strictEqual(typeof engine.getProviderName, "function", "missing getProviderName");
		assert.strictEqual(typeof engine.getProviderConfig, "function", "missing getProviderConfig");
		await engine.shutdown();
	});
});
