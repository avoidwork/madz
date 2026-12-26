import { describe, it } from "node:test";
import assert from "node:assert";
import { stateImpl } from "../../../../src/tools/session/state.js";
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
	it("returns the full message history for a thread", async () => {
		const messages = [
			{ role: "user", content: "hello" },
			{ role: "assistant", content: "hi" },
		];
		const checkpointer = makeCheckpointer({ messages });
		const result = await stateImpl({ threadId: "thread-1" }, { checkpointer });
		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.threadId, "thread-1");
		assert.deepStrictEqual(result.messages, messages);
	});

	it("computes the effective context window", async () => {
		const messages = [
			{ role: "user", content: "hello" },
			{ role: "assistant", content: "hi" },
		];
		const checkpointer = makeCheckpointer({ messages });
		const result = await stateImpl({ threadId: "thread-1" }, { checkpointer });
		assert.strictEqual(result.ok, true);
		assert.deepStrictEqual(result.effectiveMessages, messages);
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
		assert.deepStrictEqual(result.messages, messages);
		assert.deepStrictEqual(result.effectiveMessages, [summaryMessage, messages[1]]);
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

describe("sessionImpl state dispatch", () => {
	it("routes the state action to stateImpl", async () => {
		const messages = [{ role: "user", content: "hello" }];
		const checkpointer = makeCheckpointer({ messages });
		const result = await sessionImpl({ action: "state", threadId: "thread-1" }, { checkpointer });
		assert.strictEqual(result.ok, true);
		assert.deepStrictEqual(result.messages, messages);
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
