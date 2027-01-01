import { describe, it } from "node:test";
import assert from "node:assert";
import {
	createTodoStore,
	updateTodoStore,
	deriveTodoStatus,
	summarizeTodos,
} from "../../../src/tui/todoStore.js";

describe("createTodoStore", () => {
	it("creates an empty store", () => {
		assert.deepStrictEqual(createTodoStore(), { todos: [], lastTouchedKey: null });
	});
});

describe("updateTodoStore — non-todo events", () => {
	it("ignores events for other tools", () => {
		const store = createTodoStore();
		const next = updateTodoStore(store, {
			type: "on_tool_end",
			name: "memory",
			data: { output: { ok: true, todos: [{ key: "a" }] } },
		});
		assert.strictEqual(next, store);
	});

	it("ignores events with a missing name", () => {
		const store = createTodoStore();
		const next = updateTodoStore(store, { type: "on_tool_end", data: {} });
		assert.strictEqual(next, store);
	});

	it("ignores unknown event types", () => {
		const store = createTodoStore();
		const next = updateTodoStore(store, { type: "message", name: "todo" });
		assert.strictEqual(next, store);
	});
});

describe("updateTodoStore — snapshots", () => {
	it("replaces the list when a list result carries todos", () => {
		let store = createTodoStore();
		store = updateTodoStore(store, {
			type: "on_tool_end",
			name: "todo",
			data: {
				output: {
					ok: true,
					todos: [
						{ key: "a", content: "first", completed: false, priority: "high" },
						{ key: "b", content: "second", completed: true, priority: "medium" },
					],
					total: 2,
				},
			},
		});
		assert.strictEqual(store.todos.length, 2);
		assert.strictEqual(store.todos[0].key, "a");
		assert.strictEqual(store.lastTouchedKey, null);
	});

	it("accepts a JSON-string payload", () => {
		let store = createTodoStore();
		store = updateTodoStore(store, {
			type: "on_tool_end",
			name: "todo",
			data: { output: JSON.stringify({ ok: true, todos: [{ key: "x" }], total: 1 }) },
		});
		assert.strictEqual(store.todos.length, 1);
	});
});

describe("updateTodoStore — targeted mutations", () => {
	it("applies a create mutation from the paired start input", () => {
		let store = createTodoStore();
		store = updateTodoStore(store, {
			type: "on_tool_start",
			name: "todo",
			data: { input: { action: "create", key: "a", content: "task a", priority: "high" } },
		});
		store = updateTodoStore(store, {
			type: "on_tool_end",
			name: "todo",
			data: { output: { ok: true, key: "a" } },
		});
		assert.strictEqual(store.todos.length, 1);
		assert.strictEqual(store.todos[0].key, "a");
		assert.strictEqual(store.todos[0].priority, "high");
		assert.strictEqual(store.lastTouchedKey, "a");
	});

	it("applies a complete mutation and clears lastTouchedKey", () => {
		let store = createTodoStore();
		store = updateTodoStore(store, {
			type: "on_tool_end",
			name: "todo",
			data: {
				output: { ok: true, todos: [{ key: "a", content: "x", completed: false }] },
			},
		});
		store = updateTodoStore(store, {
			type: "on_tool_start",
			name: "todo",
			data: { input: { action: "complete", key: "a" } },
		});
		store = updateTodoStore(store, {
			type: "on_tool_end",
			name: "todo",
			data: { output: { ok: true, key: "a" } },
		});
		assert.strictEqual(store.todos[0].completed, true);
		assert.strictEqual(store.lastTouchedKey, null);
	});

	it("applies an update mutation", () => {
		let store = createTodoStore();
		store = updateTodoStore(store, {
			type: "on_tool_end",
			name: "todo",
			data: {
				output: { ok: true, todos: [{ key: "a", content: "old", completed: false }] },
			},
		});
		store = updateTodoStore(store, {
			type: "on_tool_start",
			name: "todo",
			data: { input: { action: "update", key: "a", content: "new" } },
		});
		store = updateTodoStore(store, {
			type: "on_tool_end",
			name: "todo",
			data: { output: { ok: true, key: "a" } },
		});
		assert.strictEqual(store.todos[0].content, "new");
	});

	it("applies a delete mutation", () => {
		let store = createTodoStore();
		store = updateTodoStore(store, {
			type: "on_tool_end",
			name: "todo",
			data: {
				output: {
					ok: true,
					todos: [
						{ key: "a", content: "x", completed: false },
						{ key: "b", content: "y", completed: false },
					],
				},
			},
		});
		store = updateTodoStore(store, {
			type: "on_tool_start",
			name: "todo",
			data: { input: { action: "delete", key: "a" } },
		});
		store = updateTodoStore(store, {
			type: "on_tool_end",
			name: "todo",
			data: { output: { ok: true, key: "a" } },
		});
		assert.strictEqual(store.todos.length, 1);
		assert.strictEqual(store.todos[0].key, "b");
	});

	it("ignores a failed call (ok: false)", () => {
		let store = createTodoStore();
		store = updateTodoStore(store, {
			type: "on_tool_start",
			name: "todo",
			data: { input: { action: "create", key: "a", content: "x" } },
		});
		store = updateTodoStore(store, {
			type: "on_tool_end",
			name: "todo",
			data: { output: { ok: false, error: "key 'a' already exists" } },
		});
		assert.strictEqual(store.todos.length, 0);
		// The failed call changes no todo state.
		assert.deepStrictEqual(store.todos, []);
	});

	it("ignores a targeted result with no remembered start input", () => {
		const store = createTodoStore();
		const next = updateTodoStore(store, {
			type: "on_tool_end",
			name: "todo",
			data: { output: { ok: true, key: "a" } },
		});
		assert.strictEqual(next.todos.length, 0);
	});
});

describe("updateTodoStore — malformed payloads", () => {
	it("ignores a malformed output payload", () => {
		const store = createTodoStore();
		const next = updateTodoStore(store, {
			type: "on_tool_end",
			name: "todo",
			data: { output: "not json {" },
		});
		assert.strictEqual(next, store);
	});

	it("ignores a missing output payload", () => {
		const store = createTodoStore();
		const next = updateTodoStore(store, {
			type: "on_tool_end",
			name: "todo",
			data: {},
		});
		assert.strictEqual(next, store);
	});

	it("ignores a start event with a malformed input", () => {
		const store = createTodoStore();
		const next = updateTodoStore(store, {
			type: "on_tool_start",
			name: "todo",
			data: { input: null },
		});
		assert.strictEqual(next, store);
	});

	it("ignores a create mutation missing content", () => {
		let store = createTodoStore();
		store = updateTodoStore(store, {
			type: "on_tool_start",
			name: "todo",
			data: { input: { action: "create", key: "a" } },
		});
		store = updateTodoStore(store, {
			type: "on_tool_end",
			name: "todo",
			data: { output: { ok: true, key: "a" } },
		});
		assert.strictEqual(store.todos.length, 0);
	});
});

describe("updateTodoStore — immutability", () => {
	it("returns a new object on mutation, never mutates the input store", () => {
		const store = createTodoStore();
		const frozen = Object.freeze(store);
		const next = updateTodoStore(frozen, {
			type: "on_tool_end",
			name: "todo",
			data: { output: { ok: true, todos: [{ key: "a" }] } },
		});
		assert.notStrictEqual(next, frozen);
		assert.strictEqual(store.todos.length, 0);
	});
});

describe("deriveTodoStatus", () => {
	it("returns completed for a completed todo", () => {
		const store = { todos: [], lastTouchedKey: "a" };
		assert.strictEqual(deriveTodoStatus({ key: "a", completed: true }, store), "completed");
	});

	it("returns in_progress for the last touched non-completed todo", () => {
		const store = { todos: [], lastTouchedKey: "a" };
		assert.strictEqual(deriveTodoStatus({ key: "a", completed: false }, store), "in_progress");
	});

	it("returns pending for untouched todos", () => {
		const store = { todos: [], lastTouchedKey: "a" };
		assert.strictEqual(deriveTodoStatus({ key: "b", completed: false }, store), "pending");
	});

	it("returns pending when no todo has been touched", () => {
		const store = { todos: [], lastTouchedKey: null };
		assert.strictEqual(deriveTodoStatus({ key: "a", completed: false }, store), "pending");
	});
});

describe("summarizeTodos", () => {
	it("returns zeros for an empty list", () => {
		assert.deepStrictEqual(summarizeTodos(createTodoStore()), {
			completed: 0,
			total: 0,
			percent: 0,
		});
	});

	it("computes completed/total and percent", () => {
		const store = {
			todos: [
				{ key: "a", completed: true },
				{ key: "b", completed: true },
				{ key: "c", completed: true },
				{ key: "d", completed: false },
			],
			lastTouchedKey: null,
		};
		assert.deepStrictEqual(summarizeTodos(store), { completed: 3, total: 4, percent: 75 });
	});

	it("rounds the percent", () => {
		const store = {
			todos: [
				{ key: "a", completed: true },
				{ key: "b", completed: false },
				{ key: "c", completed: false },
			],
			lastTouchedKey: null,
		};
		assert.strictEqual(summarizeTodos(store).percent, 33);
	});
});
