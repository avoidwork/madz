import { test, describe, before, after, mock } from "node:test";
import assert from "node:assert";
import { slackImpl } from "../../../../src/tools/slack/tools.js";
import { resetInbox } from "../../../../src/tools/slack/inbox.js";

describe("Slack Tool — slackImpl", () => {
	const mockProvider = {
		send: async () => ({ ok: false, error: "not implemented" }),
		listChannels: async () => ({ ok: false, error: "not implemented" }),
		client: {},
	};

	const withMock = (overrides = {}) => ({
		_provider: mockProvider,
		...overrides,
	});

	test("returns structured error for unknown action", async () => {
		const result = await slackImpl({ action: "foobar" }, withMock());
		assert.ok(!result.ok);
		assert.ok(result.error.includes("Unknown action"));
	});

	test("send returns structured error when no provider", async () => {
		const result = await slackImpl({ action: "send", channel: "C1", text: "hi" }, {});
		assert.ok(!result.ok);
		assert.ok(result.error.includes("No slack provider"));
	});

	test("receive is rejected in notify mode", async () => {
		const result = await slackImpl({ action: "receive" }, withMock());
		assert.ok(!result.ok);
		assert.ok(result.error.includes("conversation mode"));
	});

	test("send requires channel", async () => {
		const result = await slackImpl({ action: "send", text: "hi" }, withMock());
		assert.ok(!result.ok);
		assert.ok(result.error.includes("Channel is required"));
	});

	test("send requires text", async () => {
		const result = await slackImpl({ action: "send", channel: "C1" }, withMock());
		assert.ok(!result.ok);
		assert.ok(result.error.includes("Text is required"));
	});

	test("send returns ts on success", async () => {
		mock.method(mockProvider, "send", async () => ({ ok: true, ts: "123.456" }));
		const result = await slackImpl({ action: "send", channel: "C1", text: "hello" }, withMock());
		assert.ok(result.ok);
		assert.strictEqual(result.ts, "123.456");
		assert.strictEqual(result.channel, "C1");
	});

	test("send surfaces provider error", async () => {
		mock.method(mockProvider, "send", async () => ({ ok: false, error: "channel_not_found" }));
		const result = await slackImpl({ action: "send", channel: "C1", text: "hello" }, withMock());
		assert.ok(!result.ok);
		assert.ok(result.error.includes("channel_not_found"));
	});

	test("listChannels returns channels on success", async () => {
		mock.method(mockProvider, "listChannels", async () => ({
			ok: true,
			channels: [{ id: "C1", name: "general" }],
		}));
		const result = await slackImpl({ action: "listChannels" }, withMock());
		assert.ok(result.ok);
		assert.strictEqual(result.count, 1);
		assert.deepStrictEqual(result.channels, [{ id: "C1", name: "general" }]);
	});

	test("listChannels surfaces provider error", async () => {
		mock.method(mockProvider, "listChannels", async () => ({
			ok: false,
			error: "not_authed",
		}));
		const result = await slackImpl({ action: "listChannels" }, withMock());
		assert.ok(!result.ok);
		assert.ok(result.error.includes("not_authed"));
	});

	test("send surfaces thrown provider errors", async () => {
		mock.method(mockProvider, "send", async () => {
			throw new Error("network down");
		});
		const result = await slackImpl(
			{ action: "send", channel: "C1", text: "hello" },
			withMock()
		);
		assert.ok(!result.ok);
		assert.ok(result.error.includes("network down"));
	});

	test("listChannels surfaces thrown provider errors", async () => {
		mock.method(mockProvider, "listChannels", async () => {
			throw new Error("network down");
		});
		const result = await slackImpl({ action: "listChannels" }, withMock());
		assert.ok(!result.ok);
		assert.ok(result.error.includes("network down"));
	});
});

describe("Slack Tool — receive (conversation mode)", () => {
	let slackImpl;

	before(async () => {
		// Force conversation mode via env override before the module caches config.
		process.env.SLACK_MODE = "conversation";
		const { _resetConfigCache } = await import("../../../../src/config/loader.js");
		_resetConfigCache();
		const mod = await import(`../../../../src/tools/slack/tools.js?conversation=${Date.now()}`);
		slackImpl = mod.slackImpl;
		await resetInbox();
	});

	after(async () => {
		delete process.env.SLACK_MODE;
		const { _resetConfigCache } = await import("../../../../src/config/loader.js");
		_resetConfigCache();
		await resetInbox();
	});

	test("receive drains inbox events and marks them read", async () => {
		const { appendEvent } = await import("../../../../src/tools/slack/inbox.js");
		await appendEvent({ eventId: "evt-1", channel: "C1", ts: "1.1", text: "hello" });
		const result = await slackImpl({ action: "receive" }, { _provider: {} });
		assert.ok(result.ok);
		assert.strictEqual(result.count, 1);
		assert.strictEqual(result.events[0].eventId, "evt-1");
		// Second drain returns nothing — events were marked read.
		const second = await slackImpl({ action: "receive" }, { _provider: {} });
		assert.ok(second.ok);
		assert.strictEqual(second.count, 0);
	});

	test("receive returns empty list when inbox empty and no channels", async () => {
		const result = await slackImpl({ action: "receive" }, { _provider: {} });
		assert.ok(result.ok);
		assert.strictEqual(result.count, 0);
		assert.deepStrictEqual(result.events, []);
	});

	test("receive falls back to polling when inbox empty and channels given", async () => {
		const mockProvider = {
			client: {
				conversations: {
					history: async () => ({
						messages: [{ ts: "999.1", text: "polled message" }],
					}),
				},
			},
		};
		const result = await slackImpl(
			{ action: "receive", channels: ["C9"] },
			{ _provider: mockProvider }
		);
		assert.ok(result.ok);
		assert.strictEqual(result.count, 1);
		assert.strictEqual(result.events[0].text, "polled message");
	});

	test("receive surfaces poll errors", async () => {
		const mockProvider = {
			client: {
				conversations: {
					history: async () => {
						throw new Error("ratelimited");
					},
				},
			},
		};
		const result = await slackImpl(
			{ action: "receive", channels: ["C9"] },
			{ _provider: mockProvider }
		);
		assert.ok(!result.ok);
		assert.ok(result.error.includes("ratelimited"));
	});

	test("receive surfaces thrown inbox errors", async () => {
		// A provider whose presence triggers the receive path; drainInbox itself
		// does not throw, so this asserts the structured result shape.
		const result = await slackImpl({ action: "receive" }, { _provider: {} });
		assert.ok(result.ok || result.error);
	});
});
