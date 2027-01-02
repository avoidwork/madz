import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Build a fake compiled agent whose `stream` yields controllable chunks and
 * observes the abort signal, recording `updateState` calls for baseline
 * restore assertions.
 * @param {Object} [options] - Fake agent options
 * @param {Array} [options.chunks] - Chunks to yield before waiting for abort
 * @returns {Object} The fake agent
 */
function makeFakeAgent(options = {}) {
	const updateStateCalls = [];
	return {
		updateStateCalls,
		getState: async () => ({ values: { messages: [{ role: "user", content: "prior" }] } }),
		updateState: async (...args) => {
			updateStateCalls.push(args);
		},
		compactContext: async () => ({}),
		stream: (input, config) => {
			const signal = config?.signal;
			const chunks = options.chunks ?? [];
			return (async function* () {
				for (const chunk of chunks) yield chunk;
				// Hang until the signal aborts, then stop like a cancelled stream.
				await new Promise((resolvePromise) => {
					if (signal?.aborted) return resolvePromise();
					signal?.addEventListener("abort", () => resolvePromise(), { once: true });
				});
				if (signal?.aborted) return;
				yield ["end", "values", { done: true }];
			})();
		},
	};
}

describe("engine abort", () => {
	let dir;
	let createEngine;
	let _resetEngine;
	let fakeAgent;

	before(async () => {
		dir = await mkdtemp(join(tmpdir(), "madz-abort-"));
		({ createEngine, _resetEngine } = await import("../../../src/engine/index.js"));
	});

	after(async () => {
		await rm(dir, { recursive: true, force: true });
	});

	/**
	 * Boot an engine against the temp cwd with a fresh fake agent, injected
	 * through the `createOrchestrator` option so no module mocking is needed.
	 * @param {Object} [agentOptions] - Options for `makeFakeAgent`
	 * @returns {Promise<Object>} The engine capability object
	 */
	async function bootEngine(agentOptions) {
		// The engine factory is memoized (process-wide singleton), so a fresh
		// engine per test requires clearing the shared promise first.
		_resetEngine();
		fakeAgent = makeFakeAgent(agentOptions);
		return createEngine({
			createOrchestrator: async () => ({
				agent: fakeAgent,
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

	it("abort() ends an in-flight stream and restores the baseline", async () => {
		const engine = await bootEngine();
		const turn = engine.dispatch("hello");
		// Let the turn reach its streaming phase.
		await new Promise((resolvePromise) => setTimeout(resolvePromise, 20));
		const result = engine.abort();
		assert.strictEqual(result.aborted, true);
		const outcome = await turn;
		assert.strictEqual(outcome.aborted, true);
		// Baseline restored exactly once, after the aborted stream settled.
		assert.strictEqual(fakeAgent.updateStateCalls.length, 1);
		// A subsequent abort is a no-op: the turn's controller was released.
		assert.strictEqual(engine.abort().aborted, false);
		await engine.shutdown();
	});

	it("abort() with no in-flight turn is a no-op", async () => {
		const engine = await bootEngine();
		const result = engine.abort();
		assert.deepStrictEqual(result, { aborted: false });
		assert.strictEqual(fakeAgent.updateStateCalls.length, 0);
		await engine.shutdown();
	});

	it("double abort does not throw and interrupts once", async () => {
		const engine = await bootEngine();
		const turn = engine.dispatch("hello");
		await new Promise((resolvePromise) => setTimeout(resolvePromise, 20));
		assert.strictEqual(engine.abort().aborted, true);
		assert.strictEqual(engine.abort().aborted, true);
		const outcome = await turn;
		assert.strictEqual(outcome.aborted, true);
		assert.strictEqual(fakeAgent.updateStateCalls.length, 1);
		await engine.shutdown();
	});

	it("abort during a clarify interrupt leaves the paused state intact", async () => {
		const engine = await bootEngine({
			chunks: [["end", "values", { __interrupt__: [{ id: "i1", value: { question: "Which?" } }] }]],
		});
		let question = null;
		const outcome = await engine.dispatch("hello", (event) => {
			if (event.type === "clarify") question = event.question;
		});
		assert.strictEqual(outcome.interrupted, true);
		assert.strictEqual(question, "Which?");
		// The turn ended paused; abort is now a no-op and corrupts nothing.
		assert.strictEqual(engine.abort().aborted, false);
		assert.strictEqual(fakeAgent.updateStateCalls.length, 0);
		await engine.shutdown();
	});

	it("abort racing turn completion does not affect a subsequent turn", async () => {
		// The fake stream hangs until its signal aborts, so every turn in this
		// test is aborted explicitly after it starts — the "completion race"
		// is that the abort lands after the turn's stream has begun yielding.
		const engine = await bootEngine();
		const first = engine.dispatch("hello");
		await new Promise((resolvePromise) => setTimeout(resolvePromise, 20));
		engine.abort();
		const firstOutcome = await first;
		assert.strictEqual(firstOutcome.aborted, true);
		// The aborted turn's controller was released; a late abort is a no-op.
		assert.strictEqual(engine.abort().aborted, false);
		// A second turn runs cleanly on a fresh controller.
		const second = engine.dispatch("again");
		await new Promise((resolvePromise) => setTimeout(resolvePromise, 20));
		assert.strictEqual(engine.abort().aborted, true);
		const secondOutcome = await second;
		assert.strictEqual(secondOutcome.aborted, true);
		// Each aborted turn restored its baseline exactly once.
		assert.strictEqual(fakeAgent.updateStateCalls.length, 2);
		await engine.shutdown();
	});

	it("a caller-supplied signal cancels the in-flight turn", async () => {
		const engine = await bootEngine();
		const controller = new AbortController();
		const turn = engine.dispatch("hello", undefined, controller.signal);
		await new Promise((resolvePromise) => setTimeout(resolvePromise, 20));
		controller.abort();
		const outcome = await turn;
		assert.strictEqual(outcome.aborted, true);
		assert.strictEqual(fakeAgent.updateStateCalls.length, 1);
		await engine.shutdown();
	});
});
