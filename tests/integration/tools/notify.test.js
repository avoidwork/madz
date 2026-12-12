import { describe, it, before, after } from "node:test";
import assert from "node:assert";

/**
 * Integration coverage for the notify tool: config-driven channel resolution
 * through to a mocked transport, exercising each provider end to end.
 *
 * The transport is injected via `options._fetch`, matching the `_provider`
 * injection convention used by the slack tool, so no global fetch is touched.
 */
describe("notify tool — integration", () => {
	let savedEnv;
	const KEYS = [
		"NOTIFY_ENABLED",
		"NOTIFY_CHANNELS_OPS_URL",
		"NOTIFY_CHANNELS_OPS_TYPE",
		"NOTIFY_CHANNELS_ALERTS_URL",
		"NOTIFY_CHANNELS_ALERTS_TYPE",
		"NOTIFY_CHANNELS_ALERTS_CHAT_ID",
	];

	const requests = [];

	before(() => {
		savedEnv = {};
		for (const key of KEYS) {
			savedEnv[key] = process.env[key];
			delete process.env[key];
		}
		process.env.NOTIFY_ENABLED = "true";
		process.env.NOTIFY_CHANNELS_OPS_TYPE = "discord";
		process.env.NOTIFY_CHANNELS_OPS_URL = "https://discord.test/api/webhooks/1/abc";
		process.env.NOTIFY_CHANNELS_ALERTS_TYPE = "telegram";
		process.env.NOTIFY_CHANNELS_ALERTS_URL = "https://api.telegram.org/bot123456:TOKEN";
		process.env.NOTIFY_CHANNELS_ALERTS_CHAT_ID = "-1001234567890";
	});

	after(() => {
		for (const key of KEYS) {
			if (savedEnv[key] === undefined) delete process.env[key];
			else process.env[key] = savedEnv[key];
		}
	});

	const loadImpl = async () => {
		const { _resetConfigCache } = await import("../../../src/config/loader.js");
		_resetConfigCache();
		// Cache-bust so the tool module re-reads config.
		const mod = await import(`../../../src/tools/notify/index.js?it=${Date.now()}`);
		return mod.notifyImpl;
	};

	const recordingFetch = async (url, options) => {
		requests.push({ url, options });
		return { ok: true, status: 200, text: async () => "" };
	};

	it("delivers to a discord channel resolved from env config", async () => {
		const impl = await loadImpl();
		requests.length = 0;
		const result = await impl(
			{ channel: "ops", message: "build passed" },
			{ _fetch: recordingFetch },
		);
		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.channel, "ops");
		assert.strictEqual(requests.length, 1);
		assert.strictEqual(requests[0].url, "https://discord.test/api/webhooks/1/abc");
		assert.strictEqual(requests[0].options.method, "POST");
		assert.deepStrictEqual(JSON.parse(requests[0].options.body), { text: "build passed" });
	});

	it("delivers to a telegram channel with the configured chat id", async () => {
		const impl = await loadImpl();
		requests.length = 0;
		const result = await impl(
			{ channel: "alerts", message: "deploy finished" },
			{ _fetch: recordingFetch },
		);
		assert.strictEqual(result.ok, true);
		assert.strictEqual(requests[0].url, "https://api.telegram.org/bot123456:TOKEN/sendMessage");
		assert.deepStrictEqual(JSON.parse(requests[0].options.body), {
			chat_id: "-1001234567890",
			text: "deploy finished",
		});
	});

	it("rejects an unknown channel without contacting any provider", async () => {
		const impl = await loadImpl();
		requests.length = 0;
		const result = await impl({ channel: "missing", message: "hello" }, { _fetch: recordingFetch });
		assert.strictEqual(result.ok, false);
		assert.match(result.error, /Unknown notify channel/);
		assert.strictEqual(requests.length, 0);
	});

	it("surfaces a provider rate limit as a structured error", async () => {
		const impl = await loadImpl();
		const result = await impl(
			{ channel: "ops", message: "hello" },
			{ _fetch: async () => ({ ok: false, status: 429, text: async () => "retry later" }) },
		);
		assert.strictEqual(result.ok, false);
		assert.match(result.error, /rate limited/);
	});

	it("surfaces a provider server error as a structured error", async () => {
		const impl = await loadImpl();
		const result = await impl(
			{ channel: "ops", message: "hello" },
			{ _fetch: async () => ({ ok: false, status: 503, text: async () => "unavailable" }) },
		);
		assert.strictEqual(result.ok, false);
		assert.match(result.error, /HTTP 503/);
	});

	it("aborts a request that exceeds the channel timeout", async () => {
		const impl = await loadImpl();
		const result = await impl(
			{ channel: "ops", message: "hello" },
			{
				_config: {
					notify: {
						timeout: 30,
						channels: {
							ops: { type: "discord", url: "https://discord.test/hook", timeout: 30 },
						},
					},
				},
				_fetch: (url, options) =>
					new Promise((resolve, reject) => {
						options.signal.addEventListener("abort", () =>
							reject(new Error("This operation was aborted")),
						);
					}),
			},
		);
		assert.strictEqual(result.ok, false);
		assert.match(result.error, /timed out/);
	});

	it("reports a transport failure as a structured error", async () => {
		const impl = await loadImpl();
		const result = await impl(
			{ channel: "ops", message: "hello" },
			{
				_fetch: async () => {
					throw new Error("getaddrinfo ENOTFOUND");
				},
			},
		);
		assert.strictEqual(result.ok, false);
		assert.match(result.error, /ENOTFOUND/);
	});
});
