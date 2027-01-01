/**
 * Webhook delivery tests (#2871).
 * Covers HMAC signing, payload shape, URL allowlist validation, event
 * subscription, retry classification, and delivery retry behavior.
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { createHmac } from "node:crypto";

const mod = await import("../../../src/sandbox/webhookDelivery.js");
const {
	signPayload,
	buildPayload,
	validateWebhookEndpoints,
	subscribesTo,
	isRetryable,
	deliverWebhook,
} = mod;

describe("signPayload", () => {
	it("produces a sha256= prefixed HMAC-SHA256 signature", () => {
		const body = '{"event":"completed"}';
		const secret = "s3cret";
		const sig = signPayload(body, secret);
		assert.match(sig, /^sha256=[0-9a-f]{64}$/);
	});

	it("matches an independently computed HMAC", () => {
		const body = '{"event":"failed"}';
		const secret = "another-secret";
		const expected = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
		assert.strictEqual(signPayload(body, secret), expected);
	});

	it("produces different signatures for different secrets", () => {
		const body = "payload";
		assert.notStrictEqual(signPayload(body, "a"), signPayload(body, "b"));
	});
});

describe("buildPayload", () => {
	it("includes the idempotency id, event, and metadata", () => {
		const payload = buildPayload(
			{ event: "completed", taskId: "t1", runId: "r1", agentName: "worker", details: { x: 1 } },
			2,
		);
		assert.strictEqual(payload.id, "t1:r1:2");
		assert.strictEqual(payload.event, "completed");
		assert.strictEqual(payload.taskId, "t1");
		assert.strictEqual(payload.runId, "r1");
		assert.strictEqual(payload.agentName, "worker");
		assert.deepStrictEqual(payload.details, { x: 1 });
		assert.ok(payload.timestamp);
	});

	it("defaults missing fields safely", () => {
		const payload = buildPayload({ event: "waiting" });
		assert.strictEqual(payload.id, "::1");
		assert.strictEqual(payload.agentName, "");
		assert.deepStrictEqual(payload.details, {});
	});
});

describe("validateWebhookEndpoints", () => {
	it("keeps an https endpoint with no allowlist", () => {
		const { endpoints, rejected } = validateWebhookEndpoints({
			endpoints: { alerts: { url: "https://hooks.example.com/madz", events: ["*"] } },
		});
		assert.ok(endpoints.alerts);
		assert.deepStrictEqual(rejected, []);
	});

	it("rejects a non-http scheme", () => {
		const { endpoints, rejected } = validateWebhookEndpoints({
			endpoints: { bad: { url: "ftp://example.com/hook", events: ["*"] } },
		});
		assert.strictEqual(endpoints.bad, undefined);
		assert.deepStrictEqual(rejected, ["bad"]);
	});

	it("rejects a host not on the allowlist", () => {
		const { endpoints, rejected } = validateWebhookEndpoints(
			{ endpoints: { alerts: { url: "https://evil.example.com/hook", events: ["*"] } } },
			["hooks.example.com"],
		);
		assert.strictEqual(endpoints.alerts, undefined);
		assert.deepStrictEqual(rejected, ["alerts"]);
	});

	it("keeps a host on the allowlist", () => {
		const { endpoints, rejected } = validateWebhookEndpoints(
			{ endpoints: { alerts: { url: "https://hooks.example.com/hook", events: ["*"] } } },
			["hooks.example.com"],
		);
		assert.ok(endpoints.alerts);
		assert.deepStrictEqual(rejected, []);
	});
});

describe("subscribesTo", () => {
	it("matches a wildcard subscription", () => {
		assert.strictEqual(subscribesTo({ events: ["*"] }, "completed"), true);
	});

	it("matches an explicit event", () => {
		assert.strictEqual(subscribesTo({ events: ["completed", "failed"] }, "failed"), true);
	});

	it("does not match an unsubscribed event", () => {
		assert.strictEqual(subscribesTo({ events: ["completed"] }, "waiting"), false);
	});

	it("defaults to all events when events is absent", () => {
		assert.strictEqual(subscribesTo({}, "waiting"), true);
	});
});

describe("isRetryable", () => {
	it("retries network errors", () => {
		assert.strictEqual(isRetryable({ networkError: true }), true);
	});

	it("retries 5xx", () => {
		assert.strictEqual(isRetryable({ status: 503 }), true);
	});

	it("retries 429", () => {
		assert.strictEqual(isRetryable({ status: 429 }), true);
	});

	it("does not retry other 4xx", () => {
		assert.strictEqual(isRetryable({ status: 400 }), false);
		assert.strictEqual(isRetryable({ status: 404 }), false);
	});
});

describe("deliverWebhook", () => {
	const baseConfig = {
		webhooks: {
			enabled: true,
			timeout: 1000,
			maxAttempts: 3,
			endpoints: {
				alerts: { url: "https://hooks.example.com/madz", events: ["*"], secret: "s3cret" },
			},
		},
	};

	it("is a no-op when disabled", async () => {
		const result = await deliverWebhook(
			{ event: "completed" },
			{ webhooks: { enabled: false, endpoints: {} } },
			{
				_fetch: async () => {
					throw new Error("should not fetch");
				},
			},
		);
		assert.deepStrictEqual(result, { ok: true, delivered: [], failed: [], skipped: [] });
	});

	it("delivers a signed payload on 2xx", async () => {
		let capturedHeaders;
		const result = await deliverWebhook(
			{ event: "completed", taskId: "t1", runId: "r1" },
			baseConfig,
			{
				_fetch: async (_url, opts) => {
					capturedHeaders = opts.headers;
					return { ok: true, status: 200 };
				},
				_sleep: async () => {},
			},
		);
		assert.deepStrictEqual(result.delivered, ["alerts"]);
		assert.deepStrictEqual(result.failed, []);
		assert.ok(capturedHeaders["X-Webhook-Signature-256"].startsWith("sha256="));
	});

	it("retries a 5xx response up to maxAttempts", async () => {
		let calls = 0;
		const result = await deliverWebhook({ event: "failed" }, baseConfig, {
			_fetch: async () => {
				calls += 1;
				return { ok: false, status: 503 };
			},
			_sleep: async () => {},
		});
		assert.strictEqual(calls, 3);
		assert.deepStrictEqual(result.failed, ["alerts"]);
	});

	it("does not retry a 4xx response", async () => {
		let calls = 0;
		const result = await deliverWebhook({ event: "failed" }, baseConfig, {
			_fetch: async () => {
				calls += 1;
				return { ok: false, status: 400 };
			},
			_sleep: async () => {},
		});
		assert.strictEqual(calls, 1);
		assert.deepStrictEqual(result.failed, ["alerts"]);
	});

	it("retries a network error", async () => {
		let calls = 0;
		const result = await deliverWebhook({ event: "waiting" }, baseConfig, {
			_fetch: async () => {
				calls += 1;
				throw new Error("ECONNREFUSED");
			},
			_sleep: async () => {},
		});
		assert.strictEqual(calls, 3);
		assert.deepStrictEqual(result.failed, ["alerts"]);
	});

	it("skips endpoints not subscribed to the event", async () => {
		const config = {
			webhooks: {
				enabled: true,
				timeout: 1000,
				maxAttempts: 3,
				endpoints: {
					onlyCompleted: { url: "https://hooks.example.com/a", events: ["completed"] },
				},
			},
		};
		const result = await deliverWebhook({ event: "waiting" }, config, {
			_fetch: async () => ({ ok: true, status: 200 }),
			_sleep: async () => {},
		});
		assert.deepStrictEqual(result.skipped, ["onlyCompleted"]);
		assert.deepStrictEqual(result.delivered, []);
	});

	it("rejects an endpoint whose URL fails the allowlist", async () => {
		const config = {
			webhooks: {
				enabled: true,
				timeout: 1000,
				maxAttempts: 3,
				endpoints: {
					alerts: { url: "https://evil.example.com/hook", events: ["*"] },
				},
			},
		};
		const result = await deliverWebhook({ event: "completed" }, config, {
			_allowlist: ["hooks.example.com"],
			_fetch: async () => {
				throw new Error("should not fetch");
			},
			_sleep: async () => {},
		});
		assert.deepStrictEqual(result.delivered, []);
		assert.deepStrictEqual(result.failed, []);
	});
});
