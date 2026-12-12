import { describe, it, before, after } from "node:test";
import assert from "node:assert";

/**
 * Env materialization for the `notify` section.
 *
 * These tests set env vars before importing the loader, because the loader
 * caches config and the reverse map at module scope.
 */
describe("notify config env materialization", () => {
	const saved = {};
	const KEYS = [
		"NOTIFY_ENABLED",
		"NOTIFY_CHANNELS_OPS_URL",
		"NOTIFY_CHANNELS_OPS_TYPE",
		"NOTIFY_CHANNELS_OPS_CHAT_ID",
		"NOTIFY_CHANNELS_OPS_TIMEOUT",
		"NOTIFY_CHANNELS_ALERTS_URL",
		"NOTIFY_CHANNELS_ALERTS_TYPE",
		"NOTIFY_CHANNELS_ALERTS_CHAT_ID",
		"NOTIFY_CHANNELS_ALERTS_TIMEOUT",
	];

	before(() => {
		for (const key of KEYS) {
			saved[key] = process.env[key];
			delete process.env[key];
		}
	});

	after(() => {
		for (const key of KEYS) {
			if (saved[key] === undefined) delete process.env[key];
			else process.env[key] = saved[key];
		}
	});

	it("materializes a channel from env vars", async () => {
		process.env.NOTIFY_ENABLED = "true";
		process.env.NOTIFY_CHANNELS_OPS_TYPE = "slack";
		process.env.NOTIFY_CHANNELS_OPS_URL = "https://hooks.slack.test/services/T0/B0/x";

		const { loadConfig, _resetConfigCache } = await import("../../../src/config/loader.js");
		_resetConfigCache();
		const notify = loadConfig().notify;

		assert.strictEqual(notify.enabled, true);
		assert.ok(notify.channels.ops, "expected an `ops` channel");
		assert.strictEqual(notify.channels.ops.type, "slack");
		assert.strictEqual(notify.channels.ops.url, "https://hooks.slack.test/services/T0/B0/x");
	});

	it("materializes a per-channel timeout as a number", async () => {
		process.env.NOTIFY_CHANNELS_OPS_TIMEOUT = "5000";

		const { loadConfig, _resetConfigCache } = await import("../../../src/config/loader.js");
		_resetConfigCache();
		const notify = loadConfig().notify;

		// `timeout` is a DROPPED_KEY in the loader, so the value arrives as a
		// string and the schema must coerce it.
		assert.strictEqual(notify.channels.ops.timeout, 5000);
	});

	it("materializes a telegram chatId", async () => {
		process.env.NOTIFY_CHANNELS_ALERTS_TYPE = "telegram";
		process.env.NOTIFY_CHANNELS_ALERTS_URL = "https://api.telegram.org/bot123456:ABC";
		process.env.NOTIFY_CHANNELS_ALERTS_CHAT_ID = "-1001234567890";

		const { loadConfig, _resetConfigCache } = await import("../../../src/config/loader.js");
		_resetConfigCache();
		const notify = loadConfig().notify;

		assert.strictEqual(notify.channels.alerts.type, "telegram");
		assert.strictEqual(notify.channels.alerts.chatId, "-1001234567890");
	});

	it("leaves the section absent-safe with no env vars", async () => {
		for (const key of KEYS) delete process.env[key];

		const { loadConfig, _resetConfigCache } = await import("../../../src/config/loader.js");
		_resetConfigCache();
		const notify = loadConfig().notify;

		assert.strictEqual(notify.enabled, false);
		assert.deepStrictEqual(notify.channels, {});
	});
});
