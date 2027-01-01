import { describe, it } from "node:test";
import assert from "node:assert";
import {
	createStreamAdapterState,
	foldSubagentEvent,
	createSubagentSnapshot,
} from "../../../src/agui/streamAdapter.js";

describe("foldSubagentEvent — lifecycle", () => {
	it("spawn creates a running entry with identity", () => {
		let state = createStreamAdapterState();
		state = foldSubagentEvent(state, {
			namespace: ["task:abc"],
			type: "subagent_message",
			data: { text: "working on it" },
			subagentType: "research",
			description: "find sources",
		});
		const entry = state.subagents["task:abc"];
		assert.strictEqual(entry.status, "running");
		assert.strictEqual(entry.subagentType, "research");
		assert.strictEqual(entry.description, "find sources");
		assert.deepStrictEqual(entry.segments, [{ type: "message", content: "working on it" }]);
	});

	it("completion transitions status to done", () => {
		let state = createStreamAdapterState();
		state = foldSubagentEvent(state, {
			namespace: ["task:abc"],
			type: "subagent_message",
			data: { text: "hi" },
		});
		state = foldSubagentEvent(state, { namespace: ["task:abc"], type: "subagent_done" });
		assert.strictEqual(state.subagents["task:abc"].status, "done");
	});

	it("error event transitions status to error", () => {
		let state = foldSubagentEvent(createStreamAdapterState(), {
			namespace: ["task:abc"],
			type: "subagent_error",
		});
		assert.strictEqual(state.subagents["task:abc"].status, "error");
	});

	it("tool start/end pairs are tracked", () => {
		let state = createStreamAdapterState();
		state = foldSubagentEvent(state, {
			namespace: ["task:abc"],
			type: "subagent_tool_start",
			name: "search",
			data: { input: { q: "x" } },
		});
		state = foldSubagentEvent(state, {
			namespace: ["task:abc"],
			type: "subagent_tool_end",
			name: "search",
			data: { output: "results" },
		});
		assert.deepStrictEqual(state.subagents["task:abc"].toolCalls, [
			{ name: "search", input: { q: "x" }, output: "results", status: "done" },
		]);
	});

	it("concurrent subagents accumulate independently", () => {
		let state = createStreamAdapterState();
		state = foldSubagentEvent(state, {
			namespace: ["task:1"],
			type: "subagent_message",
			data: { text: "one" },
		});
		state = foldSubagentEvent(state, {
			namespace: ["task:2"],
			type: "subagent_message",
			data: { text: "two" },
		});
		state = foldSubagentEvent(state, { namespace: ["task:1"], type: "subagent_done" });
		assert.strictEqual(state.subagents["task:1"].status, "done");
		assert.strictEqual(state.subagents["task:2"].status, "running");
		assert.strictEqual(state.subagents["task:1"].segments.length, 1);
		assert.strictEqual(state.subagents["task:2"].segments.length, 1);
	});
});

describe("foldSubagentEvent — defensive parsing", () => {
	it("ignores events without a namespace", () => {
		const state = createStreamAdapterState();
		assert.strictEqual(foldSubagentEvent(state, null), state);
		assert.strictEqual(foldSubagentEvent(state, { type: "subagent_done" }), state);
		assert.strictEqual(foldSubagentEvent(state, { namespace: [], type: "subagent_done" }), state);
	});

	it("ignores unknown event types", () => {
		const state = createStreamAdapterState();
		assert.strictEqual(
			foldSubagentEvent(state, { namespace: ["task:1"], type: "subagent_bogus" }),
			state,
		);
	});

	it("ignores message events with empty text", () => {
		const state = createStreamAdapterState();
		const next = foldSubagentEvent(state, { namespace: ["task:1"], type: "subagent_message" });
		assert.deepStrictEqual(next.subagents["task:1"].segments, []);
	});

	it("completion during read yields consistent snapshots", () => {
		let state = foldSubagentEvent(createStreamAdapterState(), {
			namespace: ["task:1"],
			type: "subagent_message",
			data: { text: "hi" },
		});
		const before = createSubagentSnapshot(state);
		state = foldSubagentEvent(state, { namespace: ["task:1"], type: "subagent_done" });
		const after = createSubagentSnapshot(state);
		assert.strictEqual(before.subagents["task:1"].status, "running");
		assert.strictEqual(after.subagents["task:1"].status, "done");
	});
});

describe("createSubagentSnapshot", () => {
	it("returns a SubagentDiscoverySnapshot-compatible shape", () => {
		let state = foldSubagentEvent(createStreamAdapterState(), {
			namespace: ["task:1"],
			type: "subagent_message",
			data: { text: "hi" },
			subagentType: "coding",
		});
		const snapshot = createSubagentSnapshot(state);
		assert.deepStrictEqual(Object.keys(snapshot), ["subagents"]);
		const entry = snapshot.subagents["task:1"];
		assert.strictEqual(entry.namespace, "task:1");
		assert.strictEqual(entry.subagentType, "coding");
		assert.strictEqual(entry.status, "running");
		assert.ok(typeof entry.startedAt === "number");
	});

	it("snapshot is a copy — mutating it does not affect state", () => {
		let state = foldSubagentEvent(createStreamAdapterState(), {
			namespace: ["task:1"],
			type: "subagent_done",
		});
		const snapshot = createSubagentSnapshot(state);
		snapshot.subagents["task:1"].status = "mutated";
		assert.strictEqual(state.subagents["task:1"].status, "done");
	});
});
