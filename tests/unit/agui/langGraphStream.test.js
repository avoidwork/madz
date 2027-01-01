import { describe, it } from "node:test";
import assert from "node:assert";
import { createLangGraphStreamMapper, SubagentStatus } from "../../../src/agui/langGraphStream.js";

describe("createLangGraphStreamMapper", () => {
	it("generates threadId and runId", () => {
		const mapper = createLangGraphStreamMapper();
		assert.ok(mapper.threadId);
		assert.ok(mapper.runId);
	});

	it("uses provided threadId and runId", () => {
		const mapper = createLangGraphStreamMapper({ threadId: "t1", runId: "r1" });
		assert.strictEqual(mapper.threadId, "t1");
		assert.strictEqual(mapper.runId, "r1");
	});
});

describe("mapper.emitMetadata", () => {
	it("emits a metadata part with threadId and runId", () => {
		const mapper = createLangGraphStreamMapper({ threadId: "t1", runId: "r1" });
		assert.deepStrictEqual(mapper.emitMetadata(), {
			type: "metadata",
			threadId: "t1",
			runId: "r1",
		});
	});

	it("returns null on second call", () => {
		const mapper = createLangGraphStreamMapper();
		mapper.emitMetadata();
		assert.strictEqual(mapper.emitMetadata(), null);
	});
});

describe("mapper.mapEvent", () => {
	it("emits metadata before the first content part", () => {
		const mapper = createLangGraphStreamMapper({ threadId: "t1", runId: "r1" });
		const parts = mapper.mapEvent({ type: "message", text: "hi", id: "m1" });
		assert.strictEqual(parts[0].type, "metadata");
		assert.strictEqual(parts[1].type, "messages");
	});

	it("maps message chunks to messages parts in order", () => {
		const mapper = createLangGraphStreamMapper();
		mapper.emitMetadata();
		const first = mapper.mapEvent({ type: "message", text: "Hello", id: "m1" });
		const second = mapper.mapEvent({ type: "message", text: " world", id: "m1" });
		assert.deepStrictEqual(first, [
			{
				type: "messages",
				messages: [{ type: "ai", content: "Hello", id: "m1" }],
			},
		]);
		assert.deepStrictEqual(second, [
			{
				type: "messages",
				messages: [{ type: "ai", content: " world", id: "m1" }],
			},
		]);
	});

	it("maps reasoning chunks to custom parts", () => {
		const mapper = createLangGraphStreamMapper();
		mapper.emitMetadata();
		const parts = mapper.mapEvent({ type: "reasoning", text: "thinking" });
		assert.deepStrictEqual(parts, [
			{ type: "custom", event: "reasoning", data: { text: "thinking" } },
		]);
	});

	it("maps tool start and end chunks to custom parts", () => {
		const mapper = createLangGraphStreamMapper();
		mapper.emitMetadata();
		const start = mapper.mapEvent({
			type: "on_tool_start",
			name: "web_search",
			data: { input: { query: "madz" } },
		});
		const end = mapper.mapEvent({
			type: "on_tool_end",
			name: "web_search",
			data: { output: "results" },
		});
		assert.deepStrictEqual(start, [
			{
				type: "custom",
				event: "tool_start",
				data: { name: "web_search", input: { query: "madz" } },
			},
		]);
		assert.deepStrictEqual(end, [
			{
				type: "custom",
				event: "tool_end",
				data: { name: "web_search", output: "results" },
			},
		]);
	});

	it("maps tool result chunks to custom parts", () => {
		const mapper = createLangGraphStreamMapper();
		mapper.emitMetadata();
		const parts = mapper.mapEvent({ type: "tool", name: "web_search", text: "done" });
		assert.deepStrictEqual(parts, [
			{
				type: "custom",
				event: "tool_result",
				data: { name: "web_search", text: "done" },
			},
		]);
	});

	it("maps clarify interrupts to interrupt custom parts", () => {
		const mapper = createLangGraphStreamMapper();
		mapper.emitMetadata();
		const parts = mapper.mapEvent({
			type: "clarify",
			question: "Which one?",
			choices: ["a", "b"],
			interruptId: "i1",
		});
		assert.strictEqual(parts.length, 1);
		assert.strictEqual(parts[0].type, "custom");
		assert.strictEqual(parts[0].event, "interrupt");
		assert.strictEqual(parts[0].data.kind, "clarify");
		assert.strictEqual(parts[0].data.question, "Which one?");
		assert.strictEqual(parts[0].data.interruptId, "i1");
	});

	it("maps toolApproval interrupts to interrupt custom parts", () => {
		const mapper = createLangGraphStreamMapper();
		mapper.emitMetadata();
		const parts = mapper.mapEvent({
			type: "toolApproval",
			actionRequests: [{ id: "ar1" }],
			reviewConfigs: [],
			interruptId: "i2",
		});
		assert.strictEqual(parts[0].event, "interrupt");
		assert.strictEqual(parts[0].data.kind, "toolApproval");
	});

	it("maps async subagent notifications to custom parts", () => {
		const mapper = createLangGraphStreamMapper();
		mapper.emitMetadata();
		const parts = mapper.mapEvent({
			type: "async_subagent_notification",
			text: "finished",
			data: { taskId: "t1" },
		});
		assert.deepStrictEqual(parts, [
			{
				type: "custom",
				event: "async_subagent_notification",
				data: { text: "finished", data: { taskId: "t1" } },
			},
		]);
	});

	it("forwards unknown chunk types as raw custom parts", () => {
		const mapper = createLangGraphStreamMapper();
		mapper.emitMetadata();
		const parts = mapper.mapEvent({ type: "something_new", payload: 42 });
		assert.strictEqual(parts.length, 1);
		assert.strictEqual(parts[0].type, "custom");
		assert.strictEqual(parts[0].event, "raw");
		assert.deepStrictEqual(parts[0].data.chunk, { type: "something_new", payload: 42 });
	});
});

describe("subagent discovery snapshot", () => {
	it("adds an entry when a subagent event arrives for a new subagent", () => {
		const mapper = createLangGraphStreamMapper();
		mapper.emitMetadata();
		const parts = mapper.mapEvent({
			type: "subagent_message",
			text: "working",
			namespace: ["tools:call_1"],
			subagentType: "research",
			description: "Research the topic",
		});
		assert.strictEqual(parts.length, 1);
		assert.strictEqual(parts[0].event, "subagents");
		assert.deepStrictEqual(parts[0].data.subagents, [
			{
				id: "call_1",
				subagentType: "research",
				description: "Research the topic",
				status: SubagentStatus.RUNNING,
			},
		]);
	});

	it("updates status to completed on subagent_done", () => {
		const mapper = createLangGraphStreamMapper();
		mapper.mapEvent({
			type: "subagent_message",
			text: "working",
			namespace: ["tools:call_1"],
			subagentType: "research",
		});
		const parts = mapper.mapEvent({
			type: "subagent_done",
			namespace: ["tools:call_1"],
			subagentType: "research",
		});
		assert.deepStrictEqual(parts[0].data.subagents, [
			{
				id: "call_1",
				subagentType: "research",
				description: undefined,
				status: SubagentStatus.COMPLETED,
			},
		]);
	});

	it("updates status to error on subagent_error", () => {
		const mapper = createLangGraphStreamMapper();
		mapper.emitMetadata();
		const parts = mapper.mapEvent({
			type: "subagent_error",
			namespace: ["tools:call_2"],
			subagentType: "coding",
		});
		assert.deepStrictEqual(parts[0].data.subagents, [
			{
				id: "call_2",
				subagentType: "coding",
				description: undefined,
				status: SubagentStatus.ERROR,
			},
		]);
	});

	it("tracks concurrent subagents separately", () => {
		const mapper = createLangGraphStreamMapper();
		mapper.mapEvent({
			type: "subagent_message",
			text: "a",
			namespace: ["tools:call_1"],
			subagentType: "research",
		});
		const parts = mapper.mapEvent({
			type: "subagent_message",
			text: "b",
			namespace: ["tools:call_2"],
			subagentType: "coding",
		});
		assert.strictEqual(parts[0].data.subagents.length, 2);
		assert.deepStrictEqual(
			parts[0].data.subagents.map((s) => s.id),
			["call_1", "call_2"],
		);
	});

	it("emits subagents parts for subagent tool events", () => {
		const mapper = createLangGraphStreamMapper();
		mapper.emitMetadata();
		const start = mapper.mapEvent({
			type: "subagent_tool_start",
			name: "read_file",
			namespace: ["tools:call_3"],
		});
		assert.strictEqual(start[0].event, "subagents");
		assert.strictEqual(start[0].data.subagents[0].id, "call_3");
		assert.strictEqual(start[0].data.subagents[0].status, SubagentStatus.RUNNING);
	});
});

describe("mapper state parts", () => {
	it("emits a values part with the full state", () => {
		const mapper = createLangGraphStreamMapper();
		assert.deepStrictEqual(mapper.emitValues({ todos: ["a"] }), {
			type: "values",
			values: { todos: ["a"] },
		});
	});

	it("emits an updates part with a JSON Patch after values", () => {
		const mapper = createLangGraphStreamMapper();
		mapper.emitValues({ todos: ["a"] });
		const parts = mapper.emitUpdates({ todos: ["a", "b"] });
		assert.strictEqual(parts.type, "updates");
		assert.deepStrictEqual(parts.updates, [{ op: "replace", path: "/todos", value: ["a", "b"] }]);
	});

	it("emits adds for new keys in updates", () => {
		const mapper = createLangGraphStreamMapper();
		mapper.emitValues({ todos: [] });
		const parts = mapper.emitUpdates({ todos: [], status: "done" });
		assert.deepStrictEqual(parts.updates, [{ op: "add", path: "/status", value: "done" }]);
	});
});

describe("mapper terminal parts", () => {
	it("emits an end part with the result", () => {
		const mapper = createLangGraphStreamMapper();
		assert.deepStrictEqual(mapper.emitEnd({ content: "done", interrupted: false }), {
			type: "end",
			data: { content: "done", interrupted: false },
		});
	});

	it("emits an end part with an empty result by default", () => {
		const mapper = createLangGraphStreamMapper();
		assert.deepStrictEqual(mapper.emitEnd(), { type: "end", data: {} });
	});

	it("emits an error part with the message", () => {
		const mapper = createLangGraphStreamMapper();
		assert.deepStrictEqual(mapper.emitError("boom"), { type: "error", message: "boom" });
	});
});
