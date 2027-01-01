import { describe, it } from "node:test";
import assert from "node:assert";
import {
	createStreamAdapterState,
	foldStreamEvent,
	foldTerminalEvent,
	foldTodoEvent,
	foldSubagentStatusEvent,
	projectTodos,
} from "../../../src/agui/streamAdapter.js";

describe("createStreamAdapterState", () => {
	it("starts with empty messages and projections", () => {
		const state = createStreamAdapterState();
		assert.deepStrictEqual(state.messages, []);
		assert.deepStrictEqual(state.values.todos, {});
		assert.deepStrictEqual(state.values.subagentStatus, {});
		assert.deepStrictEqual(state.subagents, {});
		assert.strictEqual(state.done, false);
	});
});

describe("foldStreamEvent — message accumulation", () => {
	it("appends message events in arrival order", () => {
		let state = createStreamAdapterState();
		state = foldStreamEvent(state, [null, "messages", { type: "ai", content: "Hello" }]);
		state = foldStreamEvent(state, [null, "messages", { type: "ai", content: " world" }]);
		assert.strictEqual(state.messages.length, 2);
		assert.strictEqual(state.messages[0].content, "Hello");
		assert.strictEqual(state.messages[1].content, " world");
	});

	it("preserves tool-call messages with name and toolCalls", () => {
		let state = createStreamAdapterState();
		state = foldStreamEvent(state, [
			null,
			"messages",
			{ type: "ai", content: "", toolCalls: [{ name: "search", args: { q: "x" } }] },
		]);
		assert.strictEqual(state.messages.length, 1);
		assert.deepStrictEqual(state.messages[0].toolCalls, [{ name: "search", args: { q: "x" } }]);
	});

	it("folds tools-mode events into tool messages", () => {
		let state = createStreamAdapterState();
		state = foldStreamEvent(state, [null, "tools", { name: "search", content: "results" }]);
		assert.strictEqual(state.messages.length, 1);
		assert.strictEqual(state.messages[0].type, "tool");
		assert.strictEqual(state.messages[0].name, "search");
		assert.strictEqual(state.messages[0].content, "results");
	});

	it("returns a new state object per fold (immutable)", () => {
		const state = createStreamAdapterState();
		const next = foldStreamEvent(state, [null, "messages", { type: "ai", content: "x" }]);
		assert.notStrictEqual(next, state);
		assert.strictEqual(state.messages.length, 0);
	});
});

describe("foldStreamEvent — terminal events", () => {
	it("marks state done on done-mode tuple", () => {
		let state = createStreamAdapterState();
		state = foldStreamEvent(state, [null, "done", {}]);
		assert.strictEqual(state.done, true);
	});

	it("ignores events after the terminal event", () => {
		let state = createStreamAdapterState();
		state = foldStreamEvent(state, [null, "done", {}]);
		const after = foldStreamEvent(state, [null, "messages", { type: "ai", content: "late" }]);
		assert.strictEqual(after, state);
		assert.strictEqual(after.messages.length, 0);
	});

	it("foldTerminalEvent marks done and ignores repeats", () => {
		let state = createStreamAdapterState();
		state = foldTerminalEvent(state, { type: "done" });
		assert.strictEqual(state.done, true);
		const again = foldTerminalEvent(state, { type: "error" });
		assert.strictEqual(again, state);
	});
});

describe("foldStreamEvent — malformed events", () => {
	it("ignores non-array events", () => {
		const state = createStreamAdapterState();
		assert.strictEqual(foldStreamEvent(state, "nope"), state);
		assert.strictEqual(foldStreamEvent(state, null), state);
		assert.strictEqual(foldStreamEvent(state, { type: "messages" }), state);
	});

	it("ignores tuples with unknown modes", () => {
		const state = createStreamAdapterState();
		assert.strictEqual(foldStreamEvent(state, [null, "custom", {}]), state);
	});

	it("ignores malformed payloads without throwing", () => {
		const state = createStreamAdapterState();
		assert.strictEqual(foldStreamEvent(state, [null, "messages", null]), state);
		assert.strictEqual(foldStreamEvent(state, [null, "messages", { type: "bogus" }]), state);
		assert.strictEqual(foldStreamEvent(state, [null, "tools", {}]), state);
		assert.strictEqual(foldStreamEvent(state, [null]), state);
	});
});

describe("projectTodos / foldTodoEvent", () => {
	it("merges todo updates by id", () => {
		let todos = projectTodos({}, { id: "t1", content: "write spec", status: "pending" });
		todos = projectTodos(todos, { id: "t1", status: "completed" });
		todos = projectTodos(todos, { id: "t2", content: "review", status: "pending" });
		assert.deepStrictEqual(todos, {
			t1: { content: "write spec", status: "completed" },
			t2: { content: "review", status: "pending" },
		});
	});

	it("ignores updates without a string id", () => {
		const todos = projectTodos({}, { content: "orphan" });
		assert.deepStrictEqual(todos, {});
	});

	it("folds single and batch todo events into values.todos", () => {
		let state = createStreamAdapterState();
		state = foldTodoEvent(state, {
			type: "todo",
			todo: { id: "t1", content: "a", status: "pending" },
		});
		state = foldTodoEvent(state, {
			type: "todos",
			todos: [{ id: "t2", content: "b", status: "pending" }],
		});
		assert.deepStrictEqual(state.values.todos, {
			t1: { content: "a", status: "pending" },
			t2: { content: "b", status: "pending" },
		});
	});

	it("ignores malformed todo events", () => {
		const state = createStreamAdapterState();
		assert.strictEqual(foldTodoEvent(state, null), state);
		assert.strictEqual(foldTodoEvent(state, { type: "todo" }), state);
		assert.strictEqual(foldTodoEvent(state, { type: "todos", todos: "nope" }), state);
	});

	it("ignores todo events after the terminal event", () => {
		let state = foldTerminalEvent(createStreamAdapterState(), { type: "done" });
		assert.strictEqual(foldTodoEvent(state, { type: "todo", todo: { id: "t1" } }), state);
	});
});

describe("foldSubagentStatusEvent", () => {
	it("merges subagent status by namespace key", () => {
		let state = createStreamAdapterState();
		state = foldSubagentStatusEvent(state, { namespace: ["task:1"], status: "running" });
		state = foldSubagentStatusEvent(state, { namespace: ["task:1"], status: "done" });
		state = foldSubagentStatusEvent(state, { namespace: ["task:2"], status: "running" });
		assert.deepStrictEqual(state.values.subagentStatus, {
			"task:1": "done",
			"task:2": "running",
		});
	});

	it("ignores malformed status events", () => {
		const state = createStreamAdapterState();
		assert.strictEqual(foldSubagentStatusEvent(state, null), state);
		assert.strictEqual(foldSubagentStatusEvent(state, { namespace: [], status: "running" }), state);
		assert.strictEqual(
			foldSubagentStatusEvent(state, { namespace: ["x"], status: "bogus" }),
			state,
		);
	});
});
