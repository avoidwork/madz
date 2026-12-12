import { test, describe, before, after } from "node:test";
import assert from "node:assert";
import { pollChannel } from "../../../../src/tools/slack/poll.js";
import { resetInbox, loadInbox, loadCursors } from "../../../../src/tools/slack/inbox.js";

/**
 * Build a fake WebClient exposing conversations.history.
 * @param {Array<object>} messages - Messages to return
 * @returns {object} Fake client
 */
function fakeClient(messages) {
	return {
		conversations: {
			history: async () => ({ messages }),
		},
	};
}

describe("Slack Poll — polling fallback", () => {
	before(async () => {
		await resetInbox();
	});

	after(async () => {
		await resetInbox();
	});

	test("requires client and channel", async () => {
		const result = await pollChannel({});
		assert.ok(!result.ok);
		assert.ok(result.error.includes("requires"));
	});

	test("polls new messages into the inbox and advances the cursor", async () => {
		const client = fakeClient([
			{ ts: "10.2", text: "second" },
			{ ts: "10.1", text: "first" },
		]);
		const result = await pollChannel({ client, channel: "C1" });
		assert.ok(result.ok);
		assert.strictEqual(result.count, 2);
		const state = await loadInbox();
		assert.strictEqual(state.events.length, 2);
		const cursors = await loadCursors();
		assert.strictEqual(cursors.C1, "10.2");
	});

	test("does not re-poll messages at or before the cursor", async () => {
		const client = fakeClient([
			{ ts: "10.1", text: "first" },
			{ ts: "10.0", text: "old" },
		]);
		const result = await pollChannel({ client, channel: "C1" });
		assert.ok(result.ok);
		assert.strictEqual(result.count, 0);
		const state = await loadInbox();
		assert.strictEqual(state.events.length, 2);
	});

	test("surfaces API errors", async () => {
		const client = {
			conversations: {
				history: async () => {
					throw new Error("ratelimited");
				},
			},
		};
		const result = await pollChannel({ client, channel: "C2" });
		assert.ok(!result.ok);
		assert.ok(result.error.includes("ratelimited"));
	});
});
