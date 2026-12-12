import { test, describe, before, after } from "node:test";
import assert from "node:assert";
import {
	appendEvent,
	drainInbox,
	loadInbox,
	loadCursors,
	saveCursor,
	sanitizeText,
	resetInbox,
} from "../../../../src/tools/slack/inbox.js";

describe("Slack Inbox — storage", () => {
	before(async () => {
		await resetInbox();
	});

	after(async () => {
		await resetInbox();
	});

	test("appendEvent persists an event", async () => {
		const result = await appendEvent({
			eventId: "evt-1",
			channel: "C1",
			ts: "1.1",
			text: "hello",
		});
		assert.ok(result.ok);
		assert.strictEqual(result.added, true);
		const state = await loadInbox();
		assert.strictEqual(state.events.length, 1);
		assert.strictEqual(state.events[0].eventId, "evt-1");
		assert.strictEqual(state.events[0].read, false);
	});

	test("appendEvent dedupes by eventId", async () => {
		const result = await appendEvent({
			eventId: "evt-1",
			channel: "C1",
			ts: "1.1",
			text: "hello",
		});
		assert.ok(result.ok);
		assert.strictEqual(result.added, false);
		const state = await loadInbox();
		assert.strictEqual(state.events.length, 1);
	});

	test("appendEvent requires eventId", async () => {
		const result = await appendEvent({ channel: "C1", ts: "1.2", text: "x" });
		assert.ok(!result.ok);
		assert.ok(result.error.includes("eventId"));
	});

	test("drainInbox returns undelivered and marks read", async () => {
		await appendEvent({ eventId: "evt-2", channel: "C1", ts: "2.2", text: "again" });
		const drained = await drainInbox();
		assert.ok(drained.ok);
		// evt-1 (appended earlier, still unread) plus evt-2.
		assert.strictEqual(drained.events.length, 2);
		assert.ok(drained.events.some((e) => e.eventId === "evt-2"));
		const state = await loadInbox();
		assert.ok(state.events.every((e) => e.read));
	});

	test("drainInbox returns empty list when all read", async () => {
		const drained = await drainInbox();
		assert.ok(drained.ok);
		assert.strictEqual(drained.events.length, 0);
	});

	test("sanitizeText strips control characters", () => {
		assert.strictEqual(sanitizeText("hello\u0000world\u0007"), "helloworld");
		assert.strictEqual(sanitizeText("clean text"), "clean text");
		assert.strictEqual(sanitizeText(null), "");
		assert.strictEqual(sanitizeText(42), "");
	});

	test("cursors persist and reload", async () => {
		await saveCursor("C1", "123.456");
		const cursors = await loadCursors();
		assert.strictEqual(cursors.C1, "123.456");
	});
});
