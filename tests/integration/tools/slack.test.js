import { test, describe, before, after, mock } from "node:test";
import assert from "node:assert";
import { resetInbox, appendEvent } from "../../../src/tools/slack/inbox.js";

describe("Slack Tool — integration", () => {
	let slackImpl;

	const mockProvider = {
		send: async () => ({ ok: false, error: "not implemented" }),
		listChannels: async () => ({ ok: false, error: "not implemented" }),
		client: {},
	};

	before(async () => {
		// Force conversation mode so receive is exercised end-to-end.
		process.env.SLACK_MODE = "conversation";
		const { _resetConfigCache } = await import("../../../src/config/loader.js");
		_resetConfigCache();
		const mod = await import(`../../../src/tools/slack/tools.js?it=${Date.now()}`);
		slackImpl = mod.slackImpl;
		await resetInbox();
	});

	after(async () => {
		delete process.env.SLACK_MODE;
		const { _resetConfigCache } = await import("../../../src/config/loader.js");
		_resetConfigCache();
		await resetInbox();
	});

	test("send posts a message via the provider", async () => {
		mock.method(mockProvider, "send", async () => ({
			ok: true,
			ts: "1700000000.000100",
		}));
		const result = await slackImpl(
			{ action: "send", channel: "C123", text: "build passed" },
			{ _provider: mockProvider },
		);
		assert.ok(result.ok);
		assert.strictEqual(result.channel, "C123");
		assert.ok(result.ts);
	});

	test("receive drains synthetic inbox events", async () => {
		await appendEvent({
			eventId: "evt-int-1",
			channel: "C123",
			ts: "1700000000.000200",
			text: "what is the status?",
		});
		const result = await slackImpl({ action: "receive" }, { _provider: mockProvider });
		assert.ok(result.ok);
		assert.strictEqual(result.count, 1);
		assert.strictEqual(result.events[0].eventId, "evt-int-1");
		assert.strictEqual(result.events[0].text, "what is the status?");
	});

	test("listChannels returns bot channels", async () => {
		mock.method(mockProvider, "listChannels", async () => ({
			ok: true,
			channels: [
				{ id: "C1", name: "general" },
				{ id: "C2", name: "alerts" },
			],
		}));
		const result = await slackImpl({ action: "listChannels" }, { _provider: mockProvider });
		assert.ok(result.ok);
		assert.strictEqual(result.count, 2);
	});
});
