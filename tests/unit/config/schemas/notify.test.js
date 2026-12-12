import { describe, it } from "node:test";
import assert from "node:assert";
import {
	NotifySchema,
	NotifyChannelSchema,
	NOTIFY_PROVIDER_TYPES,
	NOTIFY_DEFAULT_TIMEOUT,
	NOTIFY_MAX_MESSAGE_CHARS,
} from "../../../../src/config/schemas/notify.js";

describe("NotifySchema defaults", () => {
	it("defaults enabled to false so the tool is opt-in", () => {
		const result = NotifySchema.parse({});
		assert.strictEqual(result.enabled, false);
	});

	it("defaults channels to an empty record", () => {
		const result = NotifySchema.parse({});
		assert.deepStrictEqual(result.channels, {});
	});

	it("defaults timeout to the shared default", () => {
		const result = NotifySchema.parse({});
		assert.strictEqual(result.timeout, NOTIFY_DEFAULT_TIMEOUT);
		assert.strictEqual(result.timeout, 30000);
	});
});

describe("NotifySchema provider types", () => {
	it("accepts every supported provider type", () => {
		for (const type of NOTIFY_PROVIDER_TYPES) {
			const result = NotifySchema.safeParse({
				channels: { ops: { type, url: "https://example.test/hook" } },
			});
			assert.strictEqual(result.success, true, `expected ${type} to be accepted`);
		}
	});

	it("rejects an unknown provider type", () => {
		const result = NotifySchema.safeParse({
			channels: { ops: { type: "pagerduty", url: "https://example.test/hook" } },
		});
		assert.strictEqual(result.success, false);
		assert.match(result.error.issues[0].message, /Invalid option|Invalid enum|recognized/i);
	});
});

describe("NotifyChannelSchema", () => {
	it("requires a url", () => {
		const result = NotifyChannelSchema.safeParse({ type: "discord" });
		assert.strictEqual(result.success, false);
	});

	it("rejects a malformed url", () => {
		const result = NotifyChannelSchema.safeParse({ type: "discord", url: "not-a-url" });
		assert.strictEqual(result.success, false);
	});

	it("accepts a chatId for telegram", () => {
		const result = NotifyChannelSchema.safeParse({
			type: "telegram",
			url: "https://api.telegram.org/bot123",
			chatId: "-100123",
		});
		assert.strictEqual(result.success, true);
		assert.strictEqual(result.data.chatId, "-100123");
	});

	it("coerces a string timeout from env materialization", () => {
		const result = NotifyChannelSchema.safeParse({
			type: "slack",
			url: "https://example.test/hook",
			timeout: "5000",
		});
		assert.strictEqual(result.success, true);
		assert.strictEqual(result.data.timeout, 5000);
	});

	it("rejects a non-positive timeout", () => {
		const result = NotifyChannelSchema.safeParse({
			type: "slack",
			url: "https://example.test/hook",
			timeout: 0,
		});
		assert.strictEqual(result.success, false);
	});
});

describe("NotifySchema timeout coercion", () => {
	it("coerces a string timeout on the section", () => {
		const result = NotifySchema.safeParse({ timeout: "1500" });
		assert.strictEqual(result.success, true);
		assert.strictEqual(result.data.timeout, 1500);
	});
});

describe("notify constants", () => {
	it("exposes a positive message cap", () => {
		assert.ok(NOTIFY_MAX_MESSAGE_CHARS > 0);
	});

	it("lists exactly three providers", () => {
		assert.deepStrictEqual([...NOTIFY_PROVIDER_TYPES], ["slack", "discord", "telegram"]);
	});
});
