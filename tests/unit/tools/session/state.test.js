import { describe, it } from "node:test";
import assert from "node:assert";
import { stateImpl, compactMessage, compactMessages } from "../../../../src/tools/session/state.js";
import { sessionImpl, sessionSchema } from "../../../../src/tools/session/index.js";

/**
 * Build a mock checkpointer that returns a fixed checkpoint tuple.
 * @param {object} values - The channel values to return as persisted state
 * @returns {{ getTuple: Function }} A mock checkpointer
 */
function makeCheckpointer(values) {
	return {
		getTuple: async () => ({
			checkpoint: { channel_values: values },
		}),
	};
}

describe("stateImpl", () => {
	it("returns the compacted message history for a thread", async () => {
		const messages = [
			{ role: "user", content: "hello" },
			{ role: "assistant", content: "hi" },
		];
		const checkpointer = makeCheckpointer({ messages });
		const result = await stateImpl({ threadId: "thread-1" }, { checkpointer });
		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.threadId, "thread-1");
		assert.deepStrictEqual(result.messages, [
			{ role: "human", content: "hello" },
			{ role: "ai", content: "hi" },
		]);
	});

	it("drops LangChain internals from the returned messages", async () => {
		const messages = [
			{
				role: "assistant",
				content: "hi",
				id: "msg-1",
				lc_serializable: true,
				lc_kwargs: { content: "hi" },
				additional_kwargs: { reasoning_content: "thinking..." },
				response_metadata: { finish_reason: "stop" },
			},
		];
		const checkpointer = makeCheckpointer({ messages });
		const result = await stateImpl({ threadId: "thread-1" }, { checkpointer });
		assert.strictEqual(result.ok, true);
		assert.deepStrictEqual(result.messages, [{ role: "ai", content: "hi", id: "msg-1" }]);
	});

	it("computes the effective context window", async () => {
		const messages = [
			{ role: "user", content: "hello" },
			{ role: "assistant", content: "hi" },
		];
		const checkpointer = makeCheckpointer({ messages });
		const result = await stateImpl({ threadId: "thread-1" }, { checkpointer });
		assert.strictEqual(result.ok, true);
		assert.deepStrictEqual(result.effectiveMessages, [
			{ role: "human", content: "hello" },
			{ role: "ai", content: "hi" },
		]);
	});

	it("applies the summarization event to compute the effective window", async () => {
		const summaryMessage = { role: "system", content: "summary" };
		const messages = [
			{ role: "user", content: "old" },
			{ role: "assistant", content: "recent" },
		];
		const checkpointer = makeCheckpointer({
			messages,
			_summarizationEvent: { cutoffIndex: 1, summaryMessage },
		});
		const result = await stateImpl({ threadId: "thread-1" }, { checkpointer });
		assert.strictEqual(result.ok, true);
		assert.deepStrictEqual(result.messages, [
			{ role: "human", content: "old" },
			{ role: "ai", content: "recent" },
		]);
		assert.deepStrictEqual(result.effectiveMessages, [
			{ role: "system", content: "summary" },
			{ role: "ai", content: "recent" },
		]);
	});

	it("returns empty when the thread has no persisted state", async () => {
		const checkpointer = { getTuple: async () => undefined };
		const result = await stateImpl({ threadId: "missing" }, { checkpointer });
		assert.strictEqual(result.ok, true);
		assert.deepStrictEqual(result.messages, []);
		assert.deepStrictEqual(result.effectiveMessages, []);
	});

	it("returns an error when no checkpointer is available", async () => {
		const result = await stateImpl({ threadId: "thread-1" }, {});
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("No checkpointer"));
	});

	it("returns an error when no thread_id is available", async () => {
		const checkpointer = makeCheckpointer({ messages: [] });
		const result = await stateImpl({}, { checkpointer });
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("No thread_id"));
	});

	it("returns an error when the checkpointer read fails", async () => {
		const checkpointer = {
			getTuple: async () => {
				throw new Error("boom");
			},
		};
		const result = await stateImpl({ threadId: "thread-1" }, { checkpointer });
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("Failed to read session state"));
	});
});

describe("compactMessage", () => {
	it("normalizes user/assistant roles to human/ai", () => {
		assert.deepStrictEqual(compactMessage({ role: "user", content: "hi" }), {
			role: "human",
			content: "hi",
		});
		assert.deepStrictEqual(compactMessage({ role: "assistant", content: "hi" }), {
			role: "ai",
			content: "hi",
		});
	});

	it("extracts tool calls from the message and keeps tool_call_id/name", () => {
		const compact = compactMessage({
			role: "assistant",
			content: "",
			tool_calls: [{ name: "web_search", args: { q: "cats" }, id: "call-1" }],
		});
		assert.deepStrictEqual(compact, {
			role: "ai",
			content: "",
			tool_calls: [{ name: "web_search", args: { q: "cats" }, id: "call-1" }],
		});
	});

	it("extracts tool calls from additional_kwargs (Chat Completions API)", () => {
		const compact = compactMessage({
			role: "assistant",
			content: "",
			additional_kwargs: {
				tool_calls: [{ name: "web_search", args: { q: "cats" }, id: "call-1" }],
			},
		});
		assert.deepStrictEqual(compact, {
			role: "ai",
			content: "",
			tool_calls: [{ name: "web_search", args: { q: "cats" }, id: "call-1" }],
		});
	});

	it("keeps tool_call_id and name for tool result messages", () => {
		const compact = compactMessage({
			role: "tool",
			content: "result",
			tool_call_id: "call-1",
			name: "web_search",
		});
		assert.deepStrictEqual(compact, {
			role: "tool",
			content: "result",
			tool_call_id: "call-1",
			name: "web_search",
		});
	});

	it("flattens content blocks to plain text", () => {
		const compact = compactMessage({
			role: "user",
			content: [
				{ type: "text", text: "hello" },
				{ type: "image_url", image_url: { url: "x" } },
			],
		});
		assert.deepStrictEqual(compact, { role: "human", content: "hello\n[image]" });
	});

	it("uses lc_id when id is absent", () => {
		const compact = compactMessage({ role: "user", content: "hi", lc_id: "lc-1" });
		assert.deepStrictEqual(compact, { role: "human", content: "hi", id: "lc-1" });
	});
});

describe("compactMessages", () => {
	it("returns an empty array for non-array input", () => {
		assert.deepStrictEqual(compactMessages(undefined), []);
		assert.deepStrictEqual(compactMessages(null), []);
	});

	it("maps each message through compactMessage", () => {
		const result = compactMessages([
			{ role: "user", content: "a" },
			{ role: "assistant", content: "b" },
		]);
		assert.deepStrictEqual(result, [
			{ role: "human", content: "a" },
			{ role: "ai", content: "b" },
		]);
	});
});

describe("sessionImpl state dispatch", () => {
	it("routes the state action to stateImpl", async () => {
		const messages = [{ role: "user", content: "hello" }];
		const checkpointer = makeCheckpointer({ messages });
		const result = await sessionImpl({ action: "state", threadId: "thread-1" }, { checkpointer });
		assert.strictEqual(result.ok, true);
		assert.deepStrictEqual(result.messages, [{ role: "human", content: "hello" }]);
	});
});

describe("sessionSchema state validation", () => {
	it("accepts the state action with a threadId", () => {
		const parsed = sessionSchema.safeParse({ action: "state", threadId: "thread-1" });
		assert.strictEqual(parsed.success, true);
	});

	it("rejects threadId for non-state actions", () => {
		const parsed = sessionSchema.safeParse({ action: "search", threadId: "thread-1" });
		assert.strictEqual(parsed.success, false);
	});

	it("rejects an invalid action", () => {
		const parsed = sessionSchema.safeParse({ action: "bogus" });
		assert.strictEqual(parsed.success, false);
	});
});
