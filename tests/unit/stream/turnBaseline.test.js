/**
 * Tests for the mid-turn interrupt turn baseline.
 *
 * Regression coverage for issue #2738: a user sending a `HumanMessage`
 * mid-turn (or pressing ESC) left a ghost message on the checkpointer thread,
 * because the turn baseline included the incoming `HumanMessage` while the
 * session state popped it on interrupt. The two stores diverged, so the next
 * turn resumed from the wrong point and the message echoed.
 *
 * These tests drive a real LangGraph agent against a real `MemorySaver`
 * checkpointer, so the assertions are about actual checkpointed thread state
 * rather than about source text.
 *
 * @see {@link src/stream/turnBaseline.js}
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { createAgent, FakeToolCallingModel } from "langchain";
import { MemorySaver } from "@langchain/langgraph";
import { HumanMessage } from "@langchain/core/messages";
import { consumeStream } from "../../../src/stream/consume.js";
import { SessionStateManager } from "../../../src/session/stateManager.js";
import {
	captureTurnBaseline,
	buildBaselineRestore,
	restoreTurnBaseline,
} from "../../../src/stream/turnBaseline.js";

/** Number of threads created across the suite, for unique thread ids. */
let threadSeq = 0;

/**
 * Build an agent backed by an in-memory checkpointer.
 * @returns {{agent: Object, config: Object}} The agent and its run config
 */
function makeAgent() {
	threadSeq += 1;
	const agent = createAgent({
		model: new FakeToolCallingModel({ toolCalls: [[]] }),
		checkpointer: new MemorySaver(),
	});
	return { agent, config: { configurable: { thread_id: `interrupt-${threadSeq}` } } };
}

/**
 * Run one turn the way `runAgent` + `runTurn` do: capture the baseline, record
 * the user exchange, stream, consume, then record the assistant exchange.
 * @param {Object} options - Turn inputs
 * @param {Object} options.agent - The compiled agent
 * @param {Object} options.config - LangGraph runnable config
 * @param {Object} options.sessionState - The session state manager
 * @param {string} options.text - The user message
 * @param {boolean} [options.includeIncomingInBaseline] - Reproduce the pre-fix
 *   bug by appending the incoming HumanMessage to the baseline
 * @returns {Promise<Array>} The baseline captured for this turn
 */
async function runTurn({ agent, config, sessionState, text, includeIncomingInBaseline = false }) {
	const state = await agent.getState(config);
	const inputMessages = [new HumanMessage(text)];
	// The baseline includes the incoming message so an interrupt restores it to
	// the thread (the session state preserves it on interrupt). See #2811.
	const threadBaseline = captureTurnBaseline(state, inputMessages);
	const baseline = includeIncomingInBaseline
		? { ...threadBaseline, messages: [...threadBaseline.messages, ...inputMessages] }
		: threadBaseline;

	// handleChat records the user exchange before dispatching (conversationArea.js:554).
	sessionState.addExchange({ role: "user", content: text });

	const stream = await agent.stream(
		{ messages: inputMessages },
		{
			...config,
			streamMode: ["messages", "tools", "values"],
			subgraphs: true,
		},
	);
	const { content } = await consumeStream(stream, () => {}, { showToolResults: false });

	// runTurn records the assistant exchange only when the turn completed
	// (conversationArea.js:704). An interrupted turn records nothing.
	if (content) sessionState.addExchange({ role: "assistant", content });
	return baseline;
}

/**
 * Run the interrupt cleanup the way `handleInterrupt` does: drop the aborted
 * turn's assistant tool-call message (preserving the incoming user message),
 * then restore the thread to the captured baseline.
 * @param {Object} options - Interrupt inputs
 * @param {Object} options.agent - The compiled agent
 * @param {Object} options.config - LangGraph runnable config
 * @param {Object} options.sessionState - The session state manager
 * @param {Array} options.baseline - The baseline captured at the turn start
 * @returns {Promise<boolean>} True when the thread was restored
 */
async function interrupt({ agent, config, sessionState, baseline }) {
	sessionState.removeLastAssistantToolCallMessage();
	return restoreTurnBaseline(agent, config, baseline);
}

/**
 * Render a message array as `type:content` strings for readable assertions.
 * @param {Array} messages - LangChain messages
 * @returns {string[]} The rendered shape
 */
function shape(messages) {
	return messages.map((m) => `${m._getType()}:${m.content}`);
}

describe("captureTurnBaseline", () => {
	it("returns the thread state at the start of the turn", () => {
		const prior = [new HumanMessage("q1")];
		const baseline = captureTurnBaseline({ values: { messages: prior } });
		assert.deepStrictEqual(baseline.messages, prior);
		assert.strictEqual(baseline.summarizationEvent, null);
	});

	it("includes the incoming HumanMessage", () => {
		// The baseline includes the incoming message so an interrupt restores it
		// to the thread; the session state preserves it on interrupt. See #2811.
		const threadState = { values: { messages: [new HumanMessage("q1")] } };
		const baseline = captureTurnBaseline(threadState, [new HumanMessage("q2")]);
		assert.strictEqual(baseline.messages.length, 2, "prior history plus the incoming message");
		assert.strictEqual(baseline.messages[0].content, "q1");
		assert.ok(
			baseline.messages.some((m) => m.content === "q2"),
			"the incoming HumanMessage must be in the baseline",
		);
	});

	it("captures the summarization event when present", () => {
		const event = { cutoffIndex: 1, summaryMessage: new HumanMessage("sum"), filePath: null };
		const baseline = captureTurnBaseline({
			values: { messages: [new HumanMessage("q1")], _summarizationEvent: event },
		});
		assert.deepStrictEqual(baseline.summarizationEvent, event);
	});

	it("returns an empty baseline when the state is missing", () => {
		assert.deepStrictEqual(captureTurnBaseline(undefined), {
			messages: [],
			summarizationEvent: null,
		});
		assert.deepStrictEqual(captureTurnBaseline({}), { messages: [], summarizationEvent: null });
		assert.deepStrictEqual(captureTurnBaseline({ values: {} }), {
			messages: [],
			summarizationEvent: null,
		});
	});
});

describe("buildBaselineRestore", () => {
	it("clears the messages channel and re-applies the baseline", async () => {
		const { RemoveMessage } = await import("@langchain/core/messages");
		const baseline = { messages: [new HumanMessage("q1")], summarizationEvent: null };
		const update = buildBaselineRestore(baseline);

		assert.strictEqual(update.messages.length, 2);
		assert.ok(update.messages[0] instanceof RemoveMessage);
		assert.strictEqual(update.messages[0].id, "__remove_all__");
		assert.deepStrictEqual(update.messages.slice(1), baseline.messages);
		assert.strictEqual(update._summarizationEvent, undefined);
	});

	it("restores the summarization event when present", async () => {
		const event = { cutoffIndex: 1, summaryMessage: new HumanMessage("sum"), filePath: null };
		const baseline = { messages: [new HumanMessage("q1")], summarizationEvent: event };
		const update = buildBaselineRestore(baseline);

		assert.deepStrictEqual(update._summarizationEvent, event);
	});

	it("tolerates a missing baseline", async () => {
		const { RemoveMessage } = await import("@langchain/core/messages");
		const update = buildBaselineRestore(undefined);
		assert.strictEqual(update.messages.length, 1);
		assert.ok(update.messages[0] instanceof RemoveMessage);
		assert.strictEqual(update._summarizationEvent, undefined);
	});
});

describe("restoreTurnBaseline", () => {
	it("restores the thread and reports success", async () => {
		const { agent, config } = makeAgent();
		await agent.invoke({ messages: [new HumanMessage("q1")] }, config);
		const baseline = captureTurnBaseline(await agent.getState(config));

		const restored = await restoreTurnBaseline(agent, config, baseline);
		assert.strictEqual(restored, true);
	});

	it("reports failure and surfaces the error when the checkpointer throws", async () => {
		const errors = [];
		const broken = {
			updateState: async () => {
				throw new Error("checkpointer unavailable");
			},
		};
		const restored = await restoreTurnBaseline(broken, {}, [], (err) => errors.push(err));

		assert.strictEqual(restored, false);
		assert.strictEqual(errors.length, 1);
		assert.strictEqual(errors[0].message, "checkpointer unavailable");
	});

	it("does not throw when no error handler is supplied", async () => {
		const broken = {
			updateState: async () => {
				throw new Error("checkpointer unavailable");
			},
		};
		const restored = await restoreTurnBaseline(broken, {}, []);
		assert.strictEqual(restored, false);
	});
});

describe("mid-turn interrupt ghost conversation", () => {
	it("leaves the thread matching the displayed conversation", async () => {
		const { agent, config } = makeAgent();
		const sessionState = new SessionStateManager({});
		sessionState.setSessionId(config.configurable.thread_id);

		// Turn 1 completes normally.
		await runTurn({ agent, config, sessionState, text: "q1" });

		// Turn 2 is interrupted mid-flight.
		const baseline = await runTurn({ agent, config, sessionState, text: "q2" });
		await interrupt({ agent, config, sessionState, baseline });

		const { values } = await agent.getState(config);
		const displayed = sessionState.getConversation().map((e) => `${e.role}:${e.content}`);

		// The interrupted turn's partial assistant output is dropped, but the
		// incoming user message is preserved in both stores. See issue #2811.
		assert.deepStrictEqual(shape(values.messages), ["human:q1", "ai:q1", "human:q2"]);
		assert.deepStrictEqual(displayed, ["user:q1", "assistant:q1", "user:q2"]);
		assert.deepStrictEqual(
			shape(values.messages),
			displayed.map((d) => d.replace("user:", "human:").replace("assistant:", "ai:")),
			"the thread must match what the TUI displays",
		);
	});

	it("continues linearly from the last complete turn", async () => {
		const { agent, config } = makeAgent();
		const sessionState = new SessionStateManager({});
		sessionState.setSessionId(config.configurable.thread_id);

		await runTurn({ agent, config, sessionState, text: "q1" });
		const baseline = await runTurn({ agent, config, sessionState, text: "q2" });
		await interrupt({ agent, config, sessionState, baseline });

		// The next message continues from the last complete turn, with the
		// interrupted user message preserved. See issue #2811.
		await runTurn({ agent, config, sessionState, text: "q3" });
		const { values } = await agent.getState(config);

		const humanMessages = values.messages.filter((m) => m._getType() === "human");
		assert.strictEqual(humanMessages.length, 3, "q1, the preserved q2, and q3 reach the thread");
		assert.deepStrictEqual(
			humanMessages.map((m) => m.content),
			["q1", "q2", "q3"],
		);
	});

	it("does not echo the interrupted partial assistant output on the next turn", async () => {
		const { agent, config } = makeAgent();
		const sessionState = new SessionStateManager({});
		sessionState.setSessionId(config.configurable.thread_id);

		await runTurn({ agent, config, sessionState, text: "q1" });
		const baseline = await runTurn({ agent, config, sessionState, text: "q2" });
		await interrupt({ agent, config, sessionState, baseline });

		// After the interrupt, the thread holds the prior history plus the
		// preserved user message (q2) — no partial assistant output from the
		// aborted turn survives. See issue #2811.
		const { values } = await agent.getState(config);
		assert.deepStrictEqual(shape(values.messages), ["human:q1", "ai:q1", "human:q2"]);
	});

	it("preserves the interrupted user message on the thread and in the conversation", async () => {
		// The baseline includes the incoming message and the session state
		// preserves it on interrupt, so the interrupted user message is retained
		// in both stores — only the aborted turn's partial assistant output is
		// dropped. See issue #2811.
		const { agent, config } = makeAgent();
		const sessionState = new SessionStateManager({});
		sessionState.setSessionId(config.configurable.thread_id);

		await runTurn({ agent, config, sessionState, text: "q1" });
		const baseline = await runTurn({ agent, config, sessionState, text: "q2" });
		await interrupt({ agent, config, sessionState, baseline });

		const { values } = await agent.getState(config);
		const displayed = sessionState.getConversation();

		// The interrupted user message survives in both stores.
		assert.ok(
			values.messages.some((m) => m._getType() === "human" && m.content === "q2"),
			"the interrupted user message must survive on the thread",
		);
		assert.ok(
			displayed.some((e) => e.role === "user" && e.content === "q2"),
			"the interrupted user message must survive in the conversation",
		);
		// The stores stay consistent.
		assert.strictEqual(
			values.messages.filter((m) => m._getType() === "human").length,
			displayed.filter((e) => e.role === "user").length,
			"the thread and the displayed conversation must agree on user messages",
		);
	});

	it("drops a dangling tool call left by the aborted turn", async () => {
		const { tool } = await import("langchain");
		const { z } = await import("zod");
		threadSeq += 1;
		const probe = tool(async () => "ok", {
			name: "probe",
			description: "probe",
			schema: z.object({}),
		});
		const agent = createAgent({
			model: new FakeToolCallingModel({ toolCalls: [[{ name: "probe", args: {} }], []] }),
			tools: [probe],
			checkpointer: new MemorySaver(),
		});
		const config = { configurable: { thread_id: `interrupt-tool-${threadSeq}` } };

		// Turn 1 completes a tool turn, so the thread carries real history.
		await agent.invoke({ messages: [new HumanMessage("q1")] }, config);
		const baseline = captureTurnBaseline(await agent.getState(config), [new HumanMessage("q2")]);

		// Turn 2 streams, then is abandoned mid-flight.
		const stream = await agent.stream(
			{ messages: [new HumanMessage("q2")] },
			{
				...config,
				streamMode: ["messages", "tools", "values"],
				subgraphs: true,
			},
		);
		for await (const _chunk of stream) break;

		await restoreTurnBaseline(agent, config, baseline);
		const { values } = await agent.getState(config);

		// The thread is restored to the pre-turn history plus the preserved
		// incoming user message (q2); the dangling tool call is dropped. See #2811.
		assert.deepStrictEqual(
			shape(values.messages),
			shape(baseline.messages),
			"the thread is restored to the baseline including the incoming message",
		);
		assert.ok(
			values.messages.some((m) => m._getType() === "human" && m.content === "q2"),
			"the aborted turn's user message is preserved",
		);
	});

	it("restores the thread when the stream is aborted by signal", async () => {
		const { agent, config } = makeAgent();
		const sessionState = new SessionStateManager({});
		sessionState.setSessionId(config.configurable.thread_id);

		await runTurn({ agent, config, sessionState, text: "q1" });
		const baseline = captureTurnBaseline(await agent.getState(config), [new HumanMessage("q2")]);

		const controller = new AbortController();
		const stream = await agent.stream(
			{ messages: [new HumanMessage("q2")] },
			{
				...config,
				streamMode: ["messages", "tools", "values"],
				subgraphs: true,
				signal: controller.signal,
			},
		);
		controller.abort();
		await assert.rejects(
			() => consumeStream(stream, () => {}, {}),
			(err) => {
				assert.strictEqual(err.name, "AbortError");
				return true;
			},
		);

		const restored = await restoreTurnBaseline(agent, config, baseline);
		assert.strictEqual(restored, true);

		// The prior history plus the preserved incoming user message (q2).
		const { values } = await agent.getState(config);
		assert.deepStrictEqual(shape(values.messages), ["human:q1", "ai:q1", "human:q2"]);
	});
});
