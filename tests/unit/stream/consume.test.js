/**
 * Tests for the stream consumer's event-type tracking.
 * @see {@link src/stream/consume.js}
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { consumeStream } from "../../../src/stream/consume.js";

/**
 * Build an async iterable of `[namespace, mode, payload]` tuples.
 * @param {Array<Array<unknown>>} chunks
 * @returns {AsyncIterable<Array<unknown>>}
 */
function makeStream(chunks) {
	return (async function* () {
		for (const chunk of chunks) {
			yield chunk;
		}
	})();
}

describe("consumeStream lastEventType", () => {
	it("returns null for an empty stream", async () => {
		const result = await consumeStream(makeStream([]));
		assert.strictEqual(result.lastEventType, null);
	});

	it("tracks message as the last event type", async () => {
		const result = await consumeStream(
			makeStream([
				[
					[],
					"messages",
					[{ _getType: () => "ai", text: "hello", content: [{ type: "text", text: "hello" }] }],
				],
			]),
		);
		assert.strictEqual(result.lastEventType, "message");
		assert.strictEqual(result.content, "hello");
	});

	it("tracks reasoning as the last event type (additional_kwargs)", async () => {
		const result = await consumeStream(
			makeStream([
				[
					[],
					"messages",
					[
						{
							_getType: () => "ai",
							text: "",
							additional_kwargs: { reasoning_content: "thinking..." },
						},
					],
				],
			]),
		);
		assert.strictEqual(result.lastEventType, "reasoning");
		assert.strictEqual(result.reasoning, "thinking...");
	});

	it("tracks reasoning as the last event type (content blocks)", async () => {
		const result = await consumeStream(
			makeStream([
				[
					[],
					"messages",
					[
						{
							_getType: () => "ai",
							content: [{ type: "reasoning", reasoning: "thinking...", id: "r1" }],
						},
					],
				],
			]),
		);
		assert.strictEqual(result.lastEventType, "reasoning");
		assert.strictEqual(result.reasoning, "thinking...");
	});

	it("tracks the last event when reasoning is followed by a message", async () => {
		const result = await consumeStream(
			makeStream([
				[
					[],
					"messages",
					[
						{
							_getType: () => "ai",
							text: "",
							additional_kwargs: { reasoning_content: "thinking..." },
						},
					],
				],
				[
					[],
					"messages",
					[{ _getType: () => "ai", text: "answer", content: [{ type: "text", text: "answer" }] }],
				],
			]),
		);
		assert.strictEqual(result.lastEventType, "message");
	});

	it("skips human messages (injected nudges) so they are not rendered as assistant output", async () => {
		const events = [];
		const result = await consumeStream(
			makeStream([
				[[], "messages", [{ _getType: () => "human", text: "You're looping" }]],
				[
					[],
					"messages",
					[
						{
							_getType: () => "ai",
							text: "real answer",
							content: [{ type: "text", text: "real answer" }],
						},
					],
				],
			]),
			(ev) => events.push(ev),
		);
		assert.strictEqual(result.content, "real answer");
		assert.strictEqual(result.lastEventType, "message");
		assert.strictEqual(events.length, 1);
		assert.strictEqual(events[0].text, "real answer");
	});

	it("tracks a tool event as the last event type", async () => {
		const result = await consumeStream(
			makeStream([
				[[], "messages", [{ _getType: () => "tool", text: "tool output", name: "readFile" }]],
			]),
			null,
			{ showToolResults: true },
		);
		assert.strictEqual(result.lastEventType, "tool");
	});

	it("does not set lastEventType from subagent events", async () => {
		const result = await consumeStream(
			makeStream([
				[
					[],
					"messages",
					[
						{
							_getType: () => "ai",
							text: "orchestrator",
							content: [{ type: "text", text: "orchestrator" }],
						},
					],
				],
				[
					["tools:abc"],
					"messages",
					[
						{
							_getType: () => "ai",
							text: "",
							additional_kwargs: { reasoning_content: "sub thinking" },
						},
					],
				],
			]),
		);
		assert.strictEqual(result.lastEventType, "message");
	});

	it("tracks on_tool_start and on_tool_end events", async () => {
		const events = [];
		const result = await consumeStream(
			makeStream([
				[[], "tools", { event: "on_tool_start", name: "readFile", input: {} }],
				[[], "tools", { event: "on_tool_end", name: "readFile", output: "ok" }],
			]),
			(ev) => events.push(ev),
		);
		assert.strictEqual(result.lastEventType, "on_tool_end");
		assert.strictEqual(events.length, 2);
	});

	it("forwards an async_subagent notification as a distinct event", async () => {
		const events = [];
		const result = await consumeStream(
			makeStream([
				[
					[],
					"messages",
					[
						{
							_getType: () => "human",
							text: "Background task t_42 finished.",
							additional_kwargs: {
								lc_source: "async_subagent",
								lc_data: { task_id: "t_42", status: "success" },
							},
						},
					],
				],
			]),
			(ev) => events.push(ev),
		);
		assert.strictEqual(events.length, 1);
		assert.strictEqual(events[0].type, "async_subagent_notification");
		assert.strictEqual(events[0].text, "Background task t_42 finished.");
		assert.deepStrictEqual(events[0].data, { task_id: "t_42", status: "success" });
		// A notification is not assistant output, so it must not set lastEventType.
		assert.strictEqual(result.lastEventType, null);
		assert.strictEqual(result.content, "");
	});

	it("does not emit a notification event for an ordinary human message", async () => {
		const events = [];
		const result = await consumeStream(
			makeStream([[[], "messages", [{ _getType: () => "human", text: "You're looping" }]]]),
			(ev) => events.push(ev),
		);
		assert.strictEqual(events.length, 0);
		assert.strictEqual(result.lastEventType, null);
	});

	it("marks interrupted and stops on a clarify interrupt", async () => {
		const result = await consumeStream(
			makeStream([
				[[], "values", { __interrupt__: [{ value: { question: "?", choices: [] }, id: "i1" }] }],
				[
					[],
					"messages",
					[{ _getType: () => "ai", text: "after", content: [{ type: "text", text: "after" }] }],
				],
			]),
		);
		assert.strictEqual(result.interrupted, true);
		assert.strictEqual(result.lastEventType, null);
	});
});

describe("consumeStream subagent identity", () => {
	it("attaches subagentType and description to subagent events from a task tool start", async () => {
		const events = [];
		await consumeStream(
			makeStream([
				[
					[],
					"tools",
					{
						event: "on_tool_start",
						name: "task",
						tool_call_id: "abc",
						input: { description: "Fix the bug", subagent_type: "coding" },
					},
				],
				[
					["tools:abc"],
					"messages",
					[
						{
							_getType: () => "ai",
							text: "subagent output",
							content: [{ type: "text", text: "subagent output" }],
						},
					],
				],
			]),
			(ev) => events.push(ev),
		);
		const subagentEvent = events.find((ev) => ev.type === "subagent_message");
		assert.ok(subagentEvent, "a subagent_message event should be emitted");
		assert.strictEqual(subagentEvent.subagentType, "coding");
		assert.strictEqual(subagentEvent.description, "Fix the bug");
	});

	it("omits identity on subagent events when the namespace id was not seen in a task tool start", async () => {
		const events = [];
		await consumeStream(
			makeStream([
				[
					["tools:abc"],
					"messages",
					[
						{
							_getType: () => "ai",
							text: "subagent output",
							content: [{ type: "text", text: "subagent output" }],
						},
					],
				],
			]),
			(ev) => events.push(ev),
		);
		const subagentEvent = events.find((ev) => ev.type === "subagent_message");
		assert.ok(subagentEvent, "a subagent_message event should be emitted");
		assert.strictEqual(subagentEvent.subagentType, undefined);
		assert.strictEqual(subagentEvent.description, undefined);
	});

	it("does not record identity for non-task tool starts", async () => {
		const events = [];
		await consumeStream(
			makeStream([
				[[], "tools", { event: "on_tool_start", name: "readFile", input: { path: "/tmp/x" } }],
				[
					["tools:abc"],
					"messages",
					[
						{
							_getType: () => "ai",
							text: "subagent output",
							content: [{ type: "text", text: "subagent output" }],
						},
					],
				],
			]),
			(ev) => events.push(ev),
		);
		const subagentEvent = events.find((ev) => ev.type === "subagent_message");
		assert.ok(subagentEvent, "a subagent_message event should be emitted");
		assert.strictEqual(subagentEvent.subagentType, undefined);
		assert.strictEqual(subagentEvent.description, undefined);
	});

	it("derives subagentType from lc_agent_name run metadata when the identity map has no entry", async () => {
		const events = [];
		await consumeStream(
			makeStream([
				[
					["tools:abc"],
					"messages",
					[
						{
							_getType: () => "ai",
							text: "subagent output",
							content: [{ type: "text", text: "subagent output" }],
						},
						{ lc_agent_name: "coding" },
					],
				],
			]),
			(ev) => events.push(ev),
		);
		const subagentEvent = events.find((ev) => ev.type === "subagent_message");
		assert.ok(subagentEvent, "a subagent_message event should be emitted");
		assert.strictEqual(subagentEvent.subagentType, "coding");
	});

	it("prefers the on_tool_start identity over lc_agent_name run metadata", async () => {
		const events = [];
		await consumeStream(
			makeStream([
				[
					[],
					"tools",
					{
						event: "on_tool_start",
						name: "task",
						tool_call_id: "abc",
						input: { description: "Fix the bug", subagent_type: "coding" },
					},
				],
				[
					["tools:abc"],
					"messages",
					[
						{
							_getType: () => "ai",
							text: "subagent output",
							content: [{ type: "text", text: "subagent output" }],
						},
						{ lc_agent_name: "search" },
					],
				],
			]),
			(ev) => events.push(ev),
		);
		const subagentEvent = events.find((ev) => ev.type === "subagent_message");
		assert.ok(subagentEvent, "a subagent_message event should be emitted");
		assert.strictEqual(subagentEvent.subagentType, "coding");
	});

	it("omits subagentType when run metadata has no lc_agent_name", async () => {
		const events = [];
		await consumeStream(
			makeStream([
				[
					["tools:abc"],
					"messages",
					[
						{
							_getType: () => "ai",
							text: "subagent output",
							content: [{ type: "text", text: "subagent output" }],
						},
						{},
					],
				],
			]),
			(ev) => events.push(ev),
		);
		const subagentEvent = events.find((ev) => ev.type === "subagent_message");
		assert.ok(subagentEvent, "a subagent_message event should be emitted");
		assert.strictEqual(subagentEvent.subagentType, undefined);
	});
});
