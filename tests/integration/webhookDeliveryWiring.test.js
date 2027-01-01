import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert";
import { createServer } from "node:http";
import { createHmac } from "node:crypto";
import { HumanMessage } from "@langchain/core/messages";
import { createWebhookNotifyMiddleware } from "../../src/agent/webhookNotifyMiddleware.js";
import { deliverWebhook } from "../../src/sandbox/webhookDelivery.js";

/**
 * End-to-end wiring test for webhook delivery (issue #2918): the lifecycle
 * hook observes async subagent notifications and delivers signed payloads to
 * a real local HTTP receiver through the production `deliverWebhook`.
 */

/** Build a HumanMessage carrying async-subagent notification metadata. */
function notificationMessage(event) {
	return new HumanMessage({
		content: "Task update",
		additional_kwargs: { lc_source: "async_subagent", lc_data: event },
	});
}

/** Minimal wrapModelCall request shape. */
function makeRequest(messages) {
	return { messages, systemMessage: null, model: {} };
}

/** Run one model call through a fresh middleware instance. */
async function runHook(config, messages) {
	const mw = createWebhookNotifyMiddleware({ config });
	await mw.wrapModelCall(makeRequest(messages), async () => ({ result: [] }));
	// Let fire-and-forget deliveries settle (retries included).
	await new Promise((r) => setTimeout(r, 150));
}

describe("webhook delivery wiring integration", () => {
	let server;
	let baseUrl;
	let received;
	let failTimes;

	before(async () => {
		received = [];
		failTimes = 0;
		server = createServer((req, res) => {
			let body = "";
			req.on("data", (chunk) => {
				body += chunk;
			});
			req.on("end", () => {
				received.push({
					url: req.url,
					headers: req.headers,
					body,
				});
				// First `failTimes` requests to /flaky fail with 500.
				if (req.url === "/flaky" && failTimes > 0) {
					failTimes -= 1;
					res.statusCode = 500;
					res.end("boom");
					return;
				}
				res.statusCode = 200;
				res.end("ok");
			});
		});
		await new Promise((resolve) => {
			server.listen(0, "127.0.0.1", resolve);
		});
		baseUrl = `http://127.0.0.1:${server.address().port}`;
	});

	after(async () => {
		await new Promise((resolve) => server.close(resolve));
	});

	beforeEach(() => {
		received = [];
		failTimes = 0;
	});

	it("delivers a signed payload for a completed async subagent task", async () => {
		const config = {
			webhooks: {
				enabled: true,
				timeout: 2000,
				maxAttempts: 3,
				endpoints: {
					main: { url: `${baseUrl}/hook`, secret: "s3cret", events: ["completed", "failed"] },
				},
			},
		};
		await runHook(config, [
			notificationMessage({
				task_id: "t1",
				agent_name: "researcher",
				status: "success",
				run_id: "r1",
			}),
		]);

		assert.strictEqual(received.length, 1);
		const [req] = received;
		assert.strictEqual(req.url, "/hook");
		const payload = JSON.parse(req.body);
		assert.strictEqual(payload.event, "completed");
		assert.strictEqual(payload.taskId, "t1");
		assert.strictEqual(payload.runId, "r1");
		assert.strictEqual(payload.agentName, "researcher");
		// Signature verifies against the raw body.
		const expected = "sha256=" + createHmac("sha256", "s3cret").update(req.body).digest("hex");
		assert.strictEqual(req.headers["x-webhook-signature-256"], expected);
	});

	it("retries transient failures up to maxAttempts", async () => {
		failTimes = 2; // Two 500s, then success on the third attempt.
		const config = {
			webhooks: {
				enabled: true,
				timeout: 2000,
				maxAttempts: 3,
				endpoints: { flaky: { url: `${baseUrl}/flaky`, events: ["*"] } },
			},
		};
		// Drive the production delivery path directly with a no-op sleep so the
		// retry test skips the 1s+2s exponential backoff.
		const result = await deliverWebhook(
			{ event: "failed", taskId: "t2", runId: "", agentName: "a" },
			config,
			{ _sleep: async () => {} },
		);
		assert.strictEqual(result.ok, true);
		assert.deepStrictEqual(result.delivered, ["flaky"]);
		assert.strictEqual(received.length, 3);
	});

	it("does not deliver to endpoints that do not subscribe to the event", async () => {
		const config = {
			webhooks: {
				enabled: true,
				timeout: 2000,
				maxAttempts: 1,
				endpoints: {
					onlyFailures: { url: `${baseUrl}/hook`, events: ["failed"] },
				},
			},
		};
		await runHook(config, [
			notificationMessage({ task_id: "t3", agent_name: "a", status: "success" }),
		]);
		assert.strictEqual(received.length, 0);
	});

	it("delivers nothing when no endpoints are configured", async () => {
		const config = { webhooks: { enabled: true, endpoints: {} } };
		await runHook(config, [
			notificationMessage({ task_id: "t4", agent_name: "a", status: "success" }),
		]);
		assert.strictEqual(received.length, 0);
	});

	it("skips endpoints whose URL is not on the allowlist", async () => {
		const config = {
			api: { allowlist: ["https://allowed.example.com/*"] },
			webhooks: {
				enabled: true,
				timeout: 2000,
				maxAttempts: 1,
				endpoints: {
					blocked: { url: `${baseUrl}/hook`, events: ["*"] },
				},
			},
		};
		await runHook(config, [
			notificationMessage({ task_id: "t5", agent_name: "a", status: "success" }),
		]);
		assert.strictEqual(received.length, 0);
	});

	it("delivers unsigned when the endpoint has no secret", async () => {
		const config = {
			webhooks: {
				enabled: true,
				timeout: 2000,
				maxAttempts: 1,
				endpoints: { plain: { url: `${baseUrl}/hook`, events: ["*"] } },
			},
		};
		await runHook(config, [
			notificationMessage({ task_id: "t6", agent_name: "a", status: "waiting" }),
		]);
		assert.strictEqual(received.length, 1);
		assert.strictEqual(received[0].headers["x-webhook-signature-256"], undefined);
		assert.strictEqual(JSON.parse(received[0].body).event, "waiting");
	});

	it("delivers concurrent completions independently", async () => {
		const config = {
			webhooks: {
				enabled: true,
				timeout: 2000,
				maxAttempts: 1,
				endpoints: { all: { url: `${baseUrl}/hook`, events: ["*"] } },
			},
		};
		await runHook(config, [
			notificationMessage({ task_id: "c1", agent_name: "a", status: "success" }),
			notificationMessage({ task_id: "c2", agent_name: "b", status: "error" }),
			notificationMessage({ task_id: "c3", agent_name: "c", status: "timeout" }),
		]);
		assert.strictEqual(received.length, 3);
		const events = received.map((r) => JSON.parse(r.body).taskId).sort();
		assert.deepStrictEqual(events, ["c1", "c2", "c3"]);
	});

	it("delivers nothing when webhooks are disabled", async () => {
		const config = {
			webhooks: {
				enabled: false,
				endpoints: { main: { url: `${baseUrl}/hook`, events: ["*"] } },
			},
		};
		await runHook(config, [
			notificationMessage({ task_id: "t7", agent_name: "a", status: "success" }),
		]);
		assert.strictEqual(received.length, 0);
	});
});
