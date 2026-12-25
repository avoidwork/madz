/**
 * Verification tests for the summarization window fix (issue #2757).
 *
 * The bug: `restoreTurnBaseline` restored only the `messages` channel, never
 * `_summarizationEvent`. The model's actual context window is rebuilt on every
 * call as `[summaryMessage, ...messages.slice(cutoffIndex)]` (see
 * `src/agent/effectiveMessages.js` and the deepagents summarization middleware).
 * If summarization fired during the aborted turn, the event's `cutoffIndex`
 * could exceed the restored baseline length, so `slice` returned `[]` and the
 * model saw only the summary — every prior message gone. That was the "LLM
 * behaves like we removed messages" symptom.
 *
 * The fix: `captureTurnBaseline` now captures `_summarizationEvent` alongside
 * `messages`, and `buildBaselineRestore` restores (or clears) it, so the
 * model's effective context window matches the restored thread.
 *
 * These tests drive a real LangGraph agent (with the summarization middleware
 * registered, so the `_summarizationEvent` channel exists) against a real
 * `MemorySaver` checkpointer, and assert on the effective window the model
 * would receive.
 *
 * @see {@link src/stream/turnBaseline.js}
 * @see {@link src/agent/effectiveMessages.js}
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { createAgent, FakeToolCallingModel } from "langchain";
import { MemorySaver } from "@langchain/langgraph";
import { HumanMessage } from "@langchain/core/messages";
import { createSummarizationMiddleware } from "deepagents";
import { captureTurnBaseline, restoreTurnBaseline } from "../../../src/stream/turnBaseline.js";
import { getEffectiveMessages } from "../../../src/agent/effectiveMessages.js";

/** Number of threads created across the suite, for unique thread ids. */
let threadSeq = 0;

/**
 * Build an agent backed by an in-memory checkpointer, with the summarization
 * middleware registered so the `_summarizationEvent` channel exists.
 * @returns {{agent: Object, config: Object}} The agent and its run config
 */
function makeAgent() {
	threadSeq += 1;
	const model = new FakeToolCallingModel({ toolCalls: [[]] });
	const agent = createAgent({
		model,
		checkpointer: new MemorySaver(),
		middleware: [createSummarizationMiddleware({ model, keep: { type: "messages", value: 5 } })],
	});
	return { agent, config: { configurable: { thread_id: `summ-${threadSeq}` } } };
}

/**
 * Build a summary message the way the summarization middleware does.
 * @param {string} text - The summary text
 * @returns {HumanMessage} A HumanMessage flagged as a summarization message
 */
function makeSummary(text) {
	return new HumanMessage(text, { lc_source: "summarization" });
}

/**
 * Inject a summarization event the way the middleware persists it (via a
 * Command update). The event schema requires a nullable `filePath`.
 * @param {Object} agent - The compiled agent
 * @param {Object} config - LangGraph runnable config
 * @param {number} cutoffIndex - The cutoff index
 * @param {string} summaryText - The summary text
 */
async function injectEvent(agent, config, cutoffIndex, summaryText) {
	await agent.updateState(config, {
		_summarizationEvent: {
			cutoffIndex,
			summaryMessage: makeSummary(summaryText),
			filePath: null,
		},
	});
}

describe("summarization window fix on mid-turn interrupt", () => {
	it("captures and restores the summarization event alongside the messages", async () => {
		const { agent, config } = makeAgent();
		await agent.invoke({ messages: [new HumanMessage("q1")] }, config);

		// A pre-existing summarization event from an earlier turn.
		await injectEvent(agent, config, 1, "summary of q1");
		const baseline = captureTurnBaseline(await agent.getState(config));
		assert.ok(baseline.summarizationEvent, "the baseline captures the event");

		// Interrupt: restore the thread to the turn baseline.
		const restored = await restoreTurnBaseline(agent, config, baseline);
		assert.strictEqual(restored, true);

		const { values } = await agent.getState(config);
		// The event is restored to the baseline value.
		assert.deepStrictEqual(values._summarizationEvent, baseline.summarizationEvent);
		// The effective window matches the restored thread.
		const effective = getEffectiveMessages(values);
		assert.deepStrictEqual(
			effective.map((m) => m.content),
			getEffectiveMessages({
				messages: baseline.messages,
				_summarizationEvent: baseline.summarizationEvent,
			}).map((m) => m.content),
		);
	});

	it("clears a stale event so the model window matches the restored thread", async () => {
		const { agent, config } = makeAgent();
		await agent.invoke({ messages: [new HumanMessage("q1")] }, config);
		const baseline = captureTurnBaseline(await agent.getState(config));
		assert.strictEqual(baseline.summarizationEvent, null);

		// Summarization fired during the aborted turn, with a cutoff beyond the
		// restored baseline length.
		await injectEvent(agent, config, 99, "summary of q1");

		await restoreTurnBaseline(agent, config, baseline);
		const { values } = await agent.getState(config);

		// The stale event is cleared.
		assert.strictEqual(values._summarizationEvent, undefined);
		// The model's effective window is exactly the restored thread.
		const effective = getEffectiveMessages(values);
		assert.deepStrictEqual(
			effective.map((m) => m.content),
			baseline.messages.map((m) => m.content),
			"the model sees the full restored history, not just the summary",
		);
	});

	it("does not reproduce the 'messages removed' symptom when cutoff exceeds the baseline", async () => {
		const { agent, config } = makeAgent();
		// Two complete turns of history.
		await agent.invoke({ messages: [new HumanMessage("q1")] }, config);
		await agent.invoke({ messages: [new HumanMessage("q2")] }, config);
		const baseline = captureTurnBaseline(await agent.getState(config));
		assert.ok(baseline.messages.length >= 3, "baseline has prior history");

		// Summarization fired during the aborted turn, cutting off everything.
		await injectEvent(agent, config, 999, "summary of q1 and q2");

		await restoreTurnBaseline(agent, config, baseline);
		const { values } = await agent.getState(config);
		const effective = getEffectiveMessages(values);

		// The model sees the full restored history, not just the summary.
		assert.deepStrictEqual(
			effective.map((m) => m.content),
			baseline.messages.map((m) => m.content),
			"the model sees all prior messages, none removed",
		);
		assert.ok(
			!effective.some((m) => m.content === "summary of q1 and q2"),
			"the stale summary is not in the model's window",
		);
	});

	it("preserves a legitimate pre-existing event when the cutoff is within the baseline", async () => {
		const { agent, config } = makeAgent();
		await agent.invoke({ messages: [new HumanMessage("q1")] }, config);
		await agent.invoke({ messages: [new HumanMessage("q2")] }, config);
		// A pre-existing summarization event from an earlier turn.
		await injectEvent(agent, config, 2, "summary of q1");
		const baseline = captureTurnBaseline(await agent.getState(config));

		await restoreTurnBaseline(agent, config, baseline);
		const { values } = await agent.getState(config);
		const effective = getEffectiveMessages(values);

		// The legitimate pre-existing event and its window are preserved.
		assert.deepStrictEqual(values._summarizationEvent, baseline.summarizationEvent);
		assert.strictEqual(effective[0].content, "summary of q1");
		assert.ok(
			effective.length > 1,
			"recent messages are preserved when the event cutoff is within the baseline",
		);
	});
});
