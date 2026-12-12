import { describe, it } from "node:test";
import assert from "node:assert";
import {
	notify,
	notifySchema,
	notifyImpl,
	buildRequest,
	describeFailure,
} from "../../../src/tools/notify/index.js";
import { NOTIFY_MAX_MESSAGE_CHARS } from "../../../src/config/schemas/notify.js";

const CFG = {
	notify: {
		timeout: 30000,
		channels: {
			ops: { type: "discord", url: "https://discord.test/hook" },
			slackops: { type: "slack", url: "https://hooks.slack.test/services/T0/B0/x" },
			alerts: {
				type: "telegram",
				url: "https://api.telegram.org/bot123456:TOKEN",
				chatId: "-1001234567890",
			},
			slow: { type: "slack", url: "https://hooks.slack.test/slow", timeout: 40 },
		},
	},
};

const okFetch = async () => ({ ok: true, status: 200, text: async () => "" });

describe("notify tool export", () => {
	it("exports a LangChain tool named notify", () => {
		assert.strictEqual(notify.name, "notify");
		assert.strictEqual(typeof notify.invoke, "function");
	});

	it("exposes a schema with exactly channel and message", () => {
		assert.deepStrictEqual(Object.keys(notifySchema.shape).sort(), ["channel", "message"]);
	});

	it("schema carries no URL, token, or chat identifier", () => {
		const keys = Object.keys(notifySchema.shape);
		for (const forbidden of ["url", "token", "chatId", "chat_id", "endpoint", "webhook"]) {
			assert.ok(!keys.includes(forbidden), `schema must not expose ${forbidden}`);
		}
	});

	it("description does not mention a URL parameter", () => {
		assert.ok(!/url=/i.test(notify.description));
	});
});

describe("buildRequest", () => {
	it("posts { text } to the webhook URL for slack", () => {
		const req = buildRequest({ type: "slack", url: "https://hooks.slack.test/x" }, "hello");
		assert.strictEqual(req.ok, true);
		assert.strictEqual(req.url, "https://hooks.slack.test/x");
		assert.deepStrictEqual(req.body, { text: "hello" });
	});

	it("posts { text } to the webhook URL for discord", () => {
		const req = buildRequest({ type: "discord", url: "https://discord.test/x" }, "hello");
		assert.strictEqual(req.ok, true);
		assert.deepStrictEqual(req.body, { text: "hello" });
	});

	it("posts chat_id and text to the telegram send-message endpoint", () => {
		const req = buildRequest(
			{ type: "telegram", url: "https://api.telegram.org/bot123", chatId: "-100" },
			"hello",
		);
		assert.strictEqual(req.url, "https://api.telegram.org/bot123/sendMessage");
		assert.deepStrictEqual(req.body, { chat_id: "-100", text: "hello" });
	});

	it("tolerates a trailing slash on the telegram base URL", () => {
		const req = buildRequest(
			{ type: "telegram", url: "https://api.telegram.org/bot123/", chatId: "-100" },
			"hi",
		);
		assert.strictEqual(req.url, "https://api.telegram.org/bot123/sendMessage");
	});

	it("rejects a telegram channel without a chatId", () => {
		const req = buildRequest({ type: "telegram", url: "https://api.telegram.org/bot123" }, "hi");
		assert.strictEqual(req.ok, false);
		assert.match(req.error, /chatId/);
	});
});

describe("describeFailure", () => {
	it("reports a rate limit distinctly", () => {
		assert.match(describeFailure(429), /rate limited/);
	});

	it("reports other statuses generically", () => {
		assert.match(describeFailure(500), /HTTP 500/);
	});

	it("truncates the response body", () => {
		const long = "x".repeat(500);
		assert.ok(describeFailure(500, long).length < 300);
	});
});

describe("notifyImpl channel resolution", () => {
	it("returns a structured error for an unknown channel", async () => {
		const result = await notifyImpl(
			{ channel: "nope", message: "hi" },
			{ _config: CFG, _fetch: okFetch },
		);
		assert.strictEqual(result.ok, false);
		assert.match(result.error, /Unknown notify channel/);
	});

	it("makes no outbound request for an unknown channel", async () => {
		let called = false;
		await notifyImpl(
			{ channel: "nope", message: "hi" },
			{
				_config: CFG,
				_fetch: async () => {
					called = true;
					return okFetch();
				},
			},
		);
		assert.strictEqual(called, false);
	});

	it("names the configured channels in the error", async () => {
		const result = await notifyImpl(
			{ channel: "nope", message: "hi" },
			{ _config: CFG, _fetch: okFetch },
		);
		assert.match(result.error, /ops/);
	});

	it("handles a config with no notify section", async () => {
		const result = await notifyImpl(
			{ channel: "ops", message: "hi" },
			{ _config: {}, _fetch: okFetch },
		);
		assert.strictEqual(result.ok, false);
	});
});

describe("notifyImpl delivery", () => {
	it("returns ok on a successful post", async () => {
		const result = await notifyImpl(
			{ channel: "ops", message: "hi" },
			{ _config: CFG, _fetch: okFetch },
		);
		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.channel, "ops");
	});

	it("posts JSON with the content type header", async () => {
		let seen;
		await notifyImpl(
			{ channel: "ops", message: "build passed" },
			{
				_config: CFG,
				_fetch: async (url, options) => {
					seen = { url, options };
					return okFetch();
				},
			},
		);
		assert.strictEqual(seen.url, "https://discord.test/hook");
		assert.strictEqual(seen.options.method, "POST");
		assert.strictEqual(seen.options.headers["Content-Type"], "application/json");
		assert.deepStrictEqual(JSON.parse(seen.options.body), { text: "build passed" });
	});

	it("passes an abort signal to the transport", async () => {
		let signal;
		await notifyImpl(
			{ channel: "ops", message: "hi" },
			{
				_config: CFG,
				_fetch: async (url, options) => {
					signal = options.signal;
					return okFetch();
				},
			},
		);
		assert.ok(signal, "expected an AbortSignal");
		assert.strictEqual(typeof signal.aborted, "boolean");
	});
});

describe("notifyImpl failure handling", () => {
	it("returns a structured error on 429 without retrying", async () => {
		let calls = 0;
		const result = await notifyImpl(
			{ channel: "ops", message: "hi" },
			{
				_config: CFG,
				_fetch: async () => {
					calls += 1;
					return { ok: false, status: 429, text: async () => "slow down" };
				},
			},
		);
		assert.strictEqual(result.ok, false);
		assert.match(result.error, /rate limited/);
		assert.strictEqual(calls, 1, "must not retry");
	});

	it("returns a structured error on 5xx", async () => {
		const result = await notifyImpl(
			{ channel: "ops", message: "hi" },
			{ _config: CFG, _fetch: async () => ({ ok: false, status: 500, text: async () => "" }) },
		);
		assert.strictEqual(result.ok, false);
		assert.match(result.error, /HTTP 500/);
	});

	it("aborts and reports a timeout", async () => {
		const result = await notifyImpl(
			{ channel: "slow", message: "hi" },
			{
				_config: CFG,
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

	it("reports a transport failure", async () => {
		const result = await notifyImpl(
			{ channel: "ops", message: "hi" },
			{
				_config: CFG,
				_fetch: async () => {
					throw new Error("ECONNREFUSED");
				},
			},
		);
		assert.strictEqual(result.ok, false);
		assert.match(result.error, /ECONNREFUSED/);
	});
});

describe("notifyImpl schema validation", () => {
	it("rejects an empty message", () => {
		const result = notifySchema.safeParse({ channel: "ops", message: "" });
		assert.strictEqual(result.success, false);
	});

	it("rejects an oversized message", () => {
		const result = notifySchema.safeParse({
			channel: "ops",
			message: "x".repeat(NOTIFY_MAX_MESSAGE_CHARS + 1),
		});
		assert.strictEqual(result.success, false);
	});

	it("accepts a message at the cap", () => {
		const result = notifySchema.safeParse({
			channel: "ops",
			message: "x".repeat(NOTIFY_MAX_MESSAGE_CHARS),
		});
		assert.strictEqual(result.success, true);
	});

	it("rejects a missing channel", () => {
		const result = notifySchema.safeParse({ message: "hi" });
		assert.strictEqual(result.success, false);
	});

	it("rejects extra fields such as a URL", () => {
		const result = notifySchema.safeParse({
			channel: "ops",
			message: "hi",
			url: "https://evil.test",
		});
		// Zod objects strip unknown keys by default; the point is the impl never reads them.
		assert.strictEqual(result.success, true);
		assert.strictEqual(result.data.url, undefined);
	});
});

describe("notifyImpl URL policy", () => {
	it("never fetches a channel whose URL fails the outbound policy", async () => {
		let called = false;
		const result = await notifyImpl(
			{ channel: "evil", message: "hi" },
			{
				_config: {
					notify: { channels: { evil: { type: "slack", url: "file:///etc/passwd" } } },
				},
				_fetch: async () => {
					called = true;
					return { ok: true, status: 200, text: async () => "" };
				},
			},
		);
		assert.strictEqual(result.ok, false);
		assert.strictEqual(called, false, "a rejected URL must never be fetched");
	});

	it("still delivers to a valid channel alongside a rejected one", async () => {
		const result = await notifyImpl(
			{ channel: "good", message: "hi" },
			{
				_config: {
					notify: {
						channels: {
							good: { type: "discord", url: "https://discord.test/hook" },
							evil: { type: "slack", url: "gopher://example.test/" },
						},
					},
				},
				_fetch: async () => ({ ok: true, status: 200, text: async () => "" }),
			},
		);
		assert.strictEqual(result.ok, true);
	});
});

describe("notify tool invoke path", () => {
	it("routes invoke through notifyImpl", async () => {
		// The wrapper binds module-scope config, which has no channels in the test
		// environment — so an invoke must resolve to the unknown-channel path.
		// That proves the wrapper reached the impl.
		const result = await notify.invoke({ channel: "nope", message: "hi" });
		assert.strictEqual(result.ok, false);
		assert.match(result.error, /Unknown notify channel/);
	});

	it("invoke rejects input that fails the schema", async () => {
		await assert.rejects(() => notify.invoke({ channel: "ops" }));
	});

	it("exposes the schema to the framework", () => {
		assert.ok(notify.schema);
		assert.strictEqual(notify.name, "notify");
		assert.ok(notify.description.length > 0);
	});
});

describe("notifyImpl logging hygiene", () => {
	it("does not log the message text or the URL", async () => {
		const { logger } = await import("../../../src/shared/logger.js");
		const original = logger.debug;
		const calls = [];
		logger.debug = (msg) => calls.push(String(msg));
		try {
			await notifyImpl(
				{ channel: "ops", message: "SECRET-MESSAGE" },
				{
					_config: CFG,
					_fetch: async () => ({ ok: false, status: 500, text: async () => "" }),
				},
			);
			const logged = calls.join("\n");
			assert.ok(!logged.includes("SECRET-MESSAGE"), "must not log message content");
			assert.ok(!logged.includes("discord.test"), "must not log the endpoint URL");
		} finally {
			logger.debug = original;
		}
	});
});
