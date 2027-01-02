import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Build a fake compiled agent whose `stream` yields a single end chunk so the
 * engine can boot and shut down without an LLM call.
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

describe("engine subsystem ownership", () => {
	let dir;
	let createEngine;

	before(async () => {
		dir = await mkdtemp(join(tmpdir(), "madz-subsystems-"));
		({ createEngine } = await import("../../../src/engine/index.js"));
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

	it("exposes the subsystem handles on the capability object", async () => {
		const engine = await bootEngine();
		assert.ok(engine.scheduleManager, "scheduleManager handle present");
		assert.ok(engine.gcManager, "gcManager handle present");
		assert.strictEqual(typeof engine.gcTrigger, "function", "gcTrigger is a function");
		assert.ok(engine.onboarding, "onboarding handle present");
		assert.strictEqual(engine.slackListener, null, "slackListener is null when Slack disabled");
		await engine.shutdown();
	});

	it("shutdown() is idempotent and tears down owned subsystems", async () => {
		const engine = await bootEngine();
		await engine.shutdown();
		// Repeated shutdown is a no-op and does not throw.
		await engine.shutdown();
		await engine.shutdown();
	});
});
