import { describe, it } from "node:test";
import assert from "node:assert";
import { createAguiMapper, AguiEventType, computeJsonPatch } from "../../../src/web/aguiMapper.js";

describe("AguiEventType", () => {
	it("exports all standard event types", () => {
		assert.strictEqual(AguiEventType.RUN_STARTED, "RUN_STARTED");
		assert.strictEqual(AguiEventType.RUN_FINISHED, "RUN_FINISHED");
		assert.strictEqual(AguiEventType.RUN_ERROR, "RUN_ERROR");
		assert.strictEqual(AguiEventType.TEXT_MESSAGE_START, "TEXT_MESSAGE_START");
		assert.strictEqual(AguiEventType.TEXT_MESSAGE_CONTENT, "TEXT_MESSAGE_CONTENT");
		assert.strictEqual(AguiEventType.TEXT_MESSAGE_END, "TEXT_MESSAGE_END");
		assert.strictEqual(AguiEventType.TOOL_CALL_START, "TOOL_CALL_START");
		assert.strictEqual(AguiEventType.TOOL_CALL_ARGS, "TOOL_CALL_ARGS");
		assert.strictEqual(AguiEventType.TOOL_CALL_END, "TOOL_CALL_END");
		assert.strictEqual(AguiEventType.STATE_SNAPSHOT, "STATE_SNAPSHOT");
		assert.strictEqual(AguiEventType.STATE_DELTA, "STATE_DELTA");
		assert.strictEqual(AguiEventType.CUSTOM, "CUSTOM");
		assert.strictEqual(AguiEventType.RAW, "RAW");
	});
});

describe("createAguiMapper", () => {
	it("generates threadId and runId", () => {
		const mapper = createAguiMapper();
		assert.ok(mapper.threadId);
		assert.ok(mapper.runId);
	});

	it("uses provided threadId and runId", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		assert.strictEqual(mapper.threadId, "t1");
		assert.strictEqual(mapper.runId, "r1");
	});
});

describe("mapper.emitRunStarted", () => {
	it("emits RUN_STARTED with threadId and runId", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		const event = mapper.emitRunStarted();
		assert.deepStrictEqual(event, {
			type: "RUN_STARTED",
			threadId: "t1",
			runId: "r1",
		});
	});

	it("returns null on second call", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		mapper.emitRunStarted();
		assert.strictEqual(mapper.emitRunStarted(), null);
	});
});

describe("mapper.emitRunFinished", () => {
	it("emits RUN_FINISHED with result", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		const event = mapper.emitRunFinished({ content: "done" });
		assert.deepStrictEqual(event, {
			type: "RUN_FINISHED",
			threadId: "t1",
			runId: "r1",
			result: { content: "done" },
		});
	});
});

describe("mapper.emitRunError", () => {
	it("emits RUN_ERROR with message and code", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		const event = mapper.emitRunError("something failed", "ERR_001");
		assert.deepStrictEqual(event, {
			type: "RUN_ERROR",
			threadId: "t1",
			runId: "r1",
			message: "something failed",
			code: "ERR_001",
		});
	});
});

describe("mapper.mapEvent - message events", () => {
	it("emits TEXT_MESSAGE_START then TEXT_MESSAGE_CONTENT for a new message", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		const events = mapper.mapEvent({ type: "message", text: "Hello", id: "m1" });
		// RUN_STARTED + TEXT_MESSAGE_START + TEXT_MESSAGE_CONTENT
		assert.strictEqual(events.length, 3);
		assert.strictEqual(events[0].type, "RUN_STARTED");
		assert.strictEqual(events[1].type, "TEXT_MESSAGE_START");
		assert.strictEqual(events[1].messageId, "m1");
		assert.strictEqual(events[1].role, "assistant");
		assert.strictEqual(events[2].type, "TEXT_MESSAGE_CONTENT");
		assert.strictEqual(events[2].delta, "Hello");
	});

	it("emits TEXT_MESSAGE_CONTENT for subsequent chunks of same message", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		mapper.mapEvent({ type: "message", text: "Hello", id: "m1" });
		const events = mapper.mapEvent({ type: "message", text: " world", id: "m1" });
		// Should only have TEXT_MESSAGE_CONTENT (no duplicate START)
		const contentEvents = events.filter((e) => e.type === "TEXT_MESSAGE_CONTENT");
		assert.strictEqual(contentEvents.length, 1);
		assert.strictEqual(contentEvents[0].delta, " world");
	});

	it("emits separate START for different message IDs", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		mapper.mapEvent({ type: "message", text: "First", id: "m1" });
		const events = mapper.mapEvent({ type: "message", text: "Second", id: "m2" });
		const startEvents = events.filter((e) => e.type === "TEXT_MESSAGE_START");
		assert.strictEqual(startEvents.length, 1);
		assert.strictEqual(startEvents[0].messageId, "m2");
	});
});

describe("mapper.mapEvent - reasoning events", () => {
	it("emits CUSTOM event for reasoning", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		const events = mapper.mapEvent({ type: "reasoning", text: "thinking..." });
		assert.strictEqual(events.length, 2); // RUN_STARTED + CUSTOM
		assert.strictEqual(events[1].type, "CUSTOM");
		assert.strictEqual(events[1].name, "reasoning");
		assert.strictEqual(events[1].value.text, "thinking...");
	});
});

describe("mapper.mapEvent - tool events", () => {
	it("emits TOOL_CALL_START and TOOL_CALL_ARGS for on_tool_start", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		const events = mapper.mapEvent({
			type: "on_tool_start",
			name: "web_search",
			data: { input: { query: "test" } },
		});
		assert.strictEqual(events.length, 3); // RUN_STARTED + TOOL_CALL_START + TOOL_CALL_ARGS
		assert.strictEqual(events[1].type, "TOOL_CALL_START");
		assert.strictEqual(events[1].toolCallName, "web_search");
		assert.strictEqual(events[2].type, "TOOL_CALL_ARGS");
		assert.ok(events[2].delta.includes("test"));
	});

	it("emits TOOL_CALL_END for on_tool_end", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		mapper.mapEvent({
			type: "on_tool_start",
			name: "web_search",
			data: { input: { query: "test" } },
		});
		const events = mapper.mapEvent({
			type: "on_tool_end",
			name: "web_search",
			data: { output: "results" },
		});
		const endEvents = events.filter((e) => e.type === "TOOL_CALL_END");
		assert.strictEqual(endEvents.length, 1);
	});
});

describe("mapper.mapEvent - subagent events", () => {
	it("emits CUSTOM event for subagent_message", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		const events = mapper.mapEvent({
			type: "subagent_message",
			text: "subagent output",
			subagentType: "research",
		});
		assert.strictEqual(events.length, 2); // RUN_STARTED + CUSTOM
		assert.strictEqual(events[1].type, "CUSTOM");
		assert.strictEqual(events[1].name, "subagent_message");
		assert.strictEqual(events[1].value.subagentType, "research");
	});

	it("emits CUSTOM event for subagent_done", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		const events = mapper.mapEvent({
			type: "subagent_done",
			subagentType: "coding",
		});
		assert.strictEqual(events[1].type, "CUSTOM");
		assert.strictEqual(events[1].name, "subagent_done");
	});

	it("emits CUSTOM event for subagent_error", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		const events = mapper.mapEvent({
			type: "subagent_error",
			subagentType: "coding",
		});
		assert.strictEqual(events[1].type, "CUSTOM");
		assert.strictEqual(events[1].name, "subagent_error");
	});
});

describe("mapper.mapEvent - interrupt events", () => {
	it("emits CUSTOM event for clarify interrupt", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		const events = mapper.mapEvent({
			type: "clarify",
			question: "Which option?",
		});
		assert.strictEqual(events[1].type, "CUSTOM");
		assert.strictEqual(events[1].name, "interrupt");
	});
});

describe("mapper.mapEvent - unknown events", () => {
	it("emits RAW for unrecognized event types", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		const events = mapper.mapEvent({ type: "unknown_thing", foo: "bar" });
		assert.strictEqual(events[1].type, "RAW");
		assert.deepStrictEqual(events[1].event, { type: "unknown_thing", foo: "bar" });
	});
});

describe("mapper.emitStateSnapshot", () => {
	it("emits STATE_SNAPSHOT with the provided state", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		const state = { todos: ["a", "b"], status: "running" };
		const event = mapper.emitStateSnapshot(state);
		assert.deepStrictEqual(event, {
			type: "STATE_SNAPSHOT",
			snapshot: state,
		});
	});
});

describe("mapper.emitStateDelta", () => {
	it("emits STATE_DELTA with JSON Patch operations", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		mapper.emitStateSnapshot({ todos: ["a"], status: "running" });
		const event = mapper.emitStateDelta({ todos: ["a", "b"], status: "running" });
		assert.strictEqual(event.type, "STATE_DELTA");
		assert.ok(Array.isArray(event.delta));
		assert.strictEqual(event.delta.length, 1);
		assert.strictEqual(event.delta[0].op, "replace");
		assert.strictEqual(event.delta[0].path, "/todos");
	});

	it("emits empty delta when state is unchanged", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		mapper.emitStateSnapshot({ todos: ["a"] });
		const event = mapper.emitStateDelta({ todos: ["a"] });
		assert.strictEqual(event.type, "STATE_DELTA");
		assert.deepStrictEqual(event.delta, []);
	});
});

describe("mapper.endMessage", () => {
	it("emits TEXT_MESSAGE_END for the specified message", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		mapper.mapEvent({ type: "message", text: "Hello", id: "m1" });
		const events = mapper.endMessage("m1");
		assert.strictEqual(events.length, 1);
		assert.strictEqual(events[0].type, "TEXT_MESSAGE_END");
		assert.strictEqual(events[0].messageId, "m1");
	});

	it("emits TEXT_MESSAGE_END for all active messages when no id given", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		mapper.mapEvent({ type: "message", text: "A", id: "m1" });
		mapper.mapEvent({ type: "message", text: "B", id: "m2" });
		const events = mapper.endMessage();
		assert.strictEqual(events.length, 2);
		assert.ok(events.every((e) => e.type === "TEXT_MESSAGE_END"));
	});
});

describe("mapper.flush", () => {
	it("closes all open messages and tool calls", () => {
		const mapper = createAguiMapper({ threadId: "t1", runId: "r1" });
		mapper.mapEvent({ type: "message", text: "Hello", id: "m1" });
		mapper.mapEvent({ type: "on_tool_start", name: "search", data: { input: {} } });
		const events = mapper.flush();
		const msgEnds = events.filter((e) => e.type === "TEXT_MESSAGE_END");
		const toolEnds = events.filter((e) => e.type === "TOOL_CALL_END");
		assert.strictEqual(msgEnds.length, 1);
		assert.strictEqual(toolEnds.length, 1);
	});
});

describe("computeJsonPatch", () => {
	it("emits add operations for initial state (null old)", () => {
		const patch = computeJsonPatch(null, { a: 1, b: 2 });
		assert.strictEqual(patch.length, 2);
		assert.deepStrictEqual(patch[0], { op: "add", path: "/a", value: 1 });
		assert.deepStrictEqual(patch[1], { op: "add", path: "/b", value: 2 });
	});

	it("emits replace for changed values", () => {
		const patch = computeJsonPatch({ a: 1 }, { a: 2 });
		assert.deepStrictEqual(patch, [{ op: "replace", path: "/a", value: 2 }]);
	});

	it("emits add for new keys", () => {
		const patch = computeJsonPatch({ a: 1 }, { a: 1, b: 2 });
		assert.deepStrictEqual(patch, [{ op: "add", path: "/b", value: 2 }]);
	});

	it("emits remove for deleted keys", () => {
		const patch = computeJsonPatch({ a: 1, b: 2 }, { a: 1 });
		assert.deepStrictEqual(patch, [{ op: "remove", path: "/b" }]);
	});

	it("emits empty patch for identical states", () => {
		const patch = computeJsonPatch({ a: 1, b: [1, 2] }, { a: 1, b: [1, 2] });
		assert.deepStrictEqual(patch, []);
	});

	it("escapes special characters in keys", () => {
		const patch = computeJsonPatch(null, { "a/b": 1, "c~d": 2 });
		assert.strictEqual(patch[0].path, "/a~1b");
		assert.strictEqual(patch[1].path, "/c~0d");
	});
});
