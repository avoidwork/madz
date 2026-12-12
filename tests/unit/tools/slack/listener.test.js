import { test, describe, after } from "node:test";
import assert from "node:assert";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Per-file storage so parallel test runs don't race on a shared inbox.
const storageDir = await mkdtemp(join(tmpdir(), "slack-listener-test-"));
process.env.SLACK_INBOX_FILE = join(storageDir, "slack-inbox.json");
process.env.SLACK_CURSORS_FILE = join(storageDir, "slack-cursors.json");

const { SlackListener } = await import("../../../../src/tools/slack/listener.js");
const { resetInbox, loadInbox } = await import("../../../../src/tools/slack/inbox.js");

/**
 * Build a fake SocketModeClient that records calls and can emit events.
 * @returns {object} Fake client
 */
function fakeClient() {
	const handlers = {};
	return {
		started: 0,
		disconnected: 0,
		handlers,
		on(event, fn) {
			handlers[event] = fn;
		},
		async start() {
			this.started += 1;
		},
		async disconnect() {
			this.disconnected += 1;
		},
		emit(event, payload) {
			if (handlers[event]) handlers[event](payload);
		},
	};
}

describe("Slack Listener", () => {
	describe("start", () => {
		test("connects and registers handlers", async () => {
			await resetInbox();
			const client = fakeClient();
			const listener = new SlackListener({ appToken: "xapp-test", client });
			const ok = await listener.start();
			assert.strictEqual(ok, true);
			assert.strictEqual(client.started, 1);
			assert.strictEqual(typeof client.handlers.message, "function");
			await listener.stop();
		});

		test("invokes fallback when start fails", async () => {
			await resetInbox();
			let fallbackCalled = false;
			const client = {
				on() {},
				async start() {
					throw new Error("connect failed");
				},
				async disconnect() {},
			};
			const listener = new SlackListener({
				appToken: "xapp-test",
				client,
				onFallback: () => {
					fallbackCalled = true;
				},
			});
			const ok = await listener.start();
			assert.strictEqual(ok, false);
			assert.strictEqual(fallbackCalled, true);
		});
	});

	describe("event handling", () => {
		test("persists message events to the inbox and acks the envelope", async () => {
			await resetInbox();
			const client = fakeClient();
			const listener = new SlackListener({ appToken: "xapp-test", client });
			await listener.start();
			let acked = 0;
			client.emit("message", {
				ack: async () => {
					acked += 1;
				},
				envelope_id: "env-1",
				body: {
					event_id: "evt-100",
					event: { type: "message", channel: "C1", ts: "100.1", text: "hi" },
				},
			});
			// Give the async handler a tick to complete.
			await new Promise((r) => setTimeout(r, 20));
			const state = await loadInbox();
			assert.strictEqual(state.events.length, 1);
			assert.strictEqual(state.events[0].eventId, "evt-100");
			assert.strictEqual(acked, 1);
			await listener.stop();
		});

		test("acks non-message events without persisting them", async () => {
			await resetInbox();
			const client = fakeClient();
			const listener = new SlackListener({ appToken: "xapp-test", client });
			await listener.start();
			let acked = 0;
			client.emit("message", {
				ack: async () => {
					acked += 1;
				},
				envelope_id: "env-2",
				body: { event_id: "evt-200", event: { type: "reaction_added", channel: "C1" } },
			});
			await new Promise((r) => setTimeout(r, 20));
			const state = await loadInbox();
			assert.strictEqual(state.events.length, 0);
			assert.strictEqual(acked, 1);
			await listener.stop();
		});

		test("persists even when ack is missing (test payloads)", async () => {
			await resetInbox();
			const client = fakeClient();
			const listener = new SlackListener({ appToken: "xapp-test", client });
			await listener.start();
			client.emit("message", {
				body: {
					event_id: "evt-300",
					event: { type: "message", channel: "C1", ts: "300.1", text: "no ack fn" },
				},
			});
			await new Promise((r) => setTimeout(r, 20));
			const state = await loadInbox();
			assert.strictEqual(state.events.length, 1);
			await listener.stop();
		});
	});

	describe("stop", () => {
		test("disconnects the client", async () => {
			await resetInbox();
			const client = fakeClient();
			const listener = new SlackListener({ appToken: "xapp-test", client });
			await listener.start();
			await listener.stop();
			assert.strictEqual(client.disconnected, 1);
			assert.strictEqual(listener.running, false);
		});

		after(async () => {
			await rm(storageDir, { recursive: true, force: true });
		});
	});
});
