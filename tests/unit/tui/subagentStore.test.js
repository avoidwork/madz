/**
 * Tests for the subagent store's identity persistence and status transitions.
 * @see {@link src/tui/subagentStore.js}
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { createSubagentStore, updateSubagentStore } from "../../../src/tui/subagentStore.js";

describe("updateSubagentStore — identity persistence", () => {
	it("records subagentType and description from an event", () => {
		const store = createSubagentStore();
		const next = updateSubagentStore(store, {
			type: "subagent_message",
			namespace: ["tools:abc"],
			text: "hello",
			subagentType: "coding",
			description: "Fix the bug",
		});
		assert.strictEqual(next["tools:abc"].subagentType, "coding");
		assert.strictEqual(next["tools:abc"].description, "Fix the bug");
	});

	it("preserves identity across subsequent events that omit it", () => {
		let store = createSubagentStore();
		store = updateSubagentStore(store, {
			type: "subagent_message",
			namespace: ["tools:abc"],
			text: "hello",
			subagentType: "coding",
			description: "Fix the bug",
		});
		store = updateSubagentStore(store, {
			type: "subagent_message",
			namespace: ["tools:abc"],
			text: "world",
		});
		assert.strictEqual(store["tools:abc"].subagentType, "coding");
		assert.strictEqual(store["tools:abc"].description, "Fix the bug");
	});

	it("starts each entry with status running and a startedAt timestamp", () => {
		const store = createSubagentStore();
		const next = updateSubagentStore(store, {
			type: "subagent_message",
			namespace: ["tools:abc"],
			text: "hello",
		});
		assert.strictEqual(next["tools:abc"].status, "running");
		assert.ok(typeof next["tools:abc"].startedAt === "number");
	});
});

describe("updateSubagentStore — status transitions", () => {
	it("transitions status to done on subagent_done", () => {
		let store = createSubagentStore();
		store = updateSubagentStore(store, {
			type: "subagent_message",
			namespace: ["tools:abc"],
			text: "hello",
		});
		store = updateSubagentStore(store, {
			type: "subagent_done",
			namespace: ["tools:abc"],
		});
		assert.strictEqual(store["tools:abc"].status, "done");
	});

	it("transitions status to error on subagent_error", () => {
		let store = createSubagentStore();
		store = updateSubagentStore(store, {
			type: "subagent_message",
			namespace: ["tools:abc"],
			text: "hello",
		});
		store = updateSubagentStore(store, {
			type: "subagent_error",
			namespace: ["tools:abc"],
		});
		assert.strictEqual(store["tools:abc"].status, "error");
	});

	it("keeps status running until a terminal event arrives", () => {
		let store = createSubagentStore();
		store = updateSubagentStore(store, {
			type: "subagent_message",
			namespace: ["tools:abc"],
			text: "hello",
		});
		store = updateSubagentStore(store, {
			type: "subagent_tool_start",
			namespace: ["tools:abc"],
			name: "read_file",
		});
		assert.strictEqual(store["tools:abc"].status, "running");
	});
});
