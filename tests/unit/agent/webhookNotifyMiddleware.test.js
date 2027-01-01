import { describe, it } from "node:test";
import assert from "node:assert";
import { HumanMessage } from "@langchain/core/messages";
import {
	mapTaskStatus,
	extractTaskEvent,
	createWebhookNotifyMiddleware,
} from "../../../src/agent/webhookNotifyMiddleware.js";

/** Build a HumanMessage carrying async-subagent notification metadata. */
function notificationMessage(event, { deprecated = false } = {}) {
	return new HumanMessage({
		content: "Task update",
		additional_kwargs: deprecated
			? { deepagents_notification: event }
			: { lc_source: "async_subagent", lc_data: event },
	});
}

/** Minimal wrapModelCall request shape. */
function makeRequest(messages) {
	return { messages, systemMessage: null, model: {} };
}

/** Run one model call through the middleware with a recording deliver stub. */
async function runMiddleware(middleware, messages) {
	const calls = [];
	const deliver = async (event, config, options) => {
		calls.push({ event, config, options });
		return { ok: true, delivered: [], failed: [], skipped: [] };
	};
	const mw = middleware ?? createWebhookNotifyMiddleware({ config: {}, deliver });
	const handler = async () => ({ result: [] });
	await mw.wrapModelCall(makeRequest(messages), handler);
	// Let fire-and-forget deliveries settle.
	await new Promise((r) => setImmediate(r));
	return calls;
}

describe("mapTaskStatus", () => {
	it("maps success to completed", () => {
		assert.strictEqual(mapTaskStatus("success"), "completed");
	});

	it("maps error, timeout, and cancelled to failed", () => {
		assert.strictEqual(mapTaskStatus("error"), "failed");
		assert.strictEqual(mapTaskStatus("timeout"), "failed");
		assert.strictEqual(mapTaskStatus("cancelled"), "failed");
	});

	it("maps waiting to waiting", () => {
		assert.strictEqual(mapTaskStatus("waiting"), "waiting");
	});

	it("returns null for unknown statuses", () => {
		assert.strictEqual(mapTaskStatus("bogus"), null);
		assert.strictEqual(mapTaskStatus(undefined), null);
	});
});

describe("extractTaskEvent", () => {
	it("reads the task event from notification metadata", () => {
		const msg = notificationMessage({
			task_id: "t1",
			agent_name: "researcher",
			status: "success",
			run_id: "r1",
		});
		assert.deepStrictEqual(extractTaskEvent(msg), {
			taskId: "t1",
			runId: "r1",
			agentName: "researcher",
			status: "success",
		});
	});

	it("falls back to the deprecated deepagents_notification key", () => {
		const msg = notificationMessage(
			{ task_id: "t2", agent_name: "coder", status: "error" },
			{ deprecated: true },
		);
		assert.deepStrictEqual(extractTaskEvent(msg), {
			taskId: "t2",
			runId: "",
			agentName: "coder",
			status: "error",
		});
	});

	it("ignores notifications from other sources", () => {
		const msg = new HumanMessage({
			content: "hi",
			additional_kwargs: { lc_source: "summarization", lc_data: { task_id: "t3" } },
		});
		assert.strictEqual(extractTaskEvent(msg), null);
	});

	it("returns null for malformed events (missing task id or status)", () => {
		assert.strictEqual(
			extractTaskEvent(notificationMessage({ agent_name: "x", status: "success" })),
			null,
		);
		assert.strictEqual(
			extractTaskEvent(notificationMessage({ task_id: "t4", agent_name: "x" })),
			null,
		);
		assert.strictEqual(extractTaskEvent(notificationMessage(["not", "an", "object"])), null);
		assert.strictEqual(extractTaskEvent(new HumanMessage({ content: "plain" })), null);
	});
});

describe("createWebhookNotifyMiddleware", () => {
	it("delivers a mapped event for a success notification", async () => {
		const calls = await runMiddleware(null, [
			notificationMessage({
				task_id: "t1",
				agent_name: "researcher",
				status: "success",
				run_id: "r1",
			}),
		]);
		assert.strictEqual(calls.length, 1);
		assert.deepStrictEqual(calls[0].event, {
			event: "completed",
			taskId: "t1",
			runId: "r1",
			agentName: "researcher",
		});
	});

	it("passes the api allowlist through to deliverWebhook", async () => {
		const calls = [];
		const mw = createWebhookNotifyMiddleware({
			config: { api: { allowlist: ["https://hooks.example.com/*"] } },
			deliver: async (event, config, options) => {
				calls.push({ event, config, options });
			},
		});
		await mw.wrapModelCall(
			makeRequest([notificationMessage({ task_id: "t1", agent_name: "a", status: "success" })]),
			async () => ({ result: [] }),
		);
		await new Promise((r) => setImmediate(r));
		assert.deepStrictEqual(calls[0].options, { _allowlist: ["https://hooks.example.com/*"] });
	});

	it("defaults the allowlist to an empty array", async () => {
		const calls = [];
		const mw = createWebhookNotifyMiddleware({
			config: {},
			deliver: async (event, config, options) => {
				calls.push(options);
			},
		});
		await mw.wrapModelCall(
			makeRequest([notificationMessage({ task_id: "t1", agent_name: "a", status: "waiting" })]),
			async () => ({ result: [] }),
		);
		await new Promise((r) => setImmediate(r));
		assert.deepStrictEqual(calls[0], { _allowlist: [] });
	});

	it("deduplicates repeated observations of the same outcome", async () => {
		const msg = notificationMessage({
			task_id: "t1",
			agent_name: "a",
			status: "success",
			run_id: "r1",
		});
		// The same notification observed across three model calls.
		const calls = await runMiddleware(null, [msg, msg, msg]);
		assert.strictEqual(calls.length, 1);
	});

	it("delivers distinct outcomes for the same task separately", async () => {
		const calls = await runMiddleware(null, [
			notificationMessage({ task_id: "t1", agent_name: "a", status: "waiting" }),
			notificationMessage({ task_id: "t1", agent_name: "a", status: "success" }),
		]);
		assert.strictEqual(calls.length, 2);
		assert.strictEqual(calls[0].event.event, "waiting");
		assert.strictEqual(calls[1].event.event, "completed");
	});

	it("skips notifications with unknown statuses", async () => {
		const calls = await runMiddleware(null, [
			notificationMessage({ task_id: "t1", agent_name: "a", status: "bogus" }),
		]);
		assert.strictEqual(calls.length, 0);
	});

	it("skips malformed notifications without throwing", async () => {
		const calls = await runMiddleware(null, [
			new HumanMessage({ content: "plain" }),
			notificationMessage({ agent_name: "a", status: "success" }),
		]);
		assert.strictEqual(calls.length, 0);
	});

	it("isolates delivery errors from the model-call path", async () => {
		const mw = createWebhookNotifyMiddleware({
			config: {},
			deliver: async () => {
				throw new Error("endpoint exploded");
			},
		});
		const result = await mw.wrapModelCall(
			makeRequest([notificationMessage({ task_id: "t1", agent_name: "a", status: "success" })]),
			async () => ({ result: ["ok"] }),
		);
		await new Promise((r) => setImmediate(r));
		assert.deepStrictEqual(result, { result: ["ok"] });
	});

	it("handles concurrent notifications independently", async () => {
		const seen = [];
		const mw = createWebhookNotifyMiddleware({
			config: {},
			deliver: async (event) => {
				seen.push(event.taskId);
				await new Promise((r) => setTimeout(r, 5));
			},
		});
		await mw.wrapModelCall(
			makeRequest([
				notificationMessage({ task_id: "t1", agent_name: "a", status: "success" }),
				notificationMessage({ task_id: "t2", agent_name: "b", status: "error" }),
				notificationMessage({ task_id: "t3", agent_name: "c", status: "timeout" }),
			]),
			async () => ({ result: [] }),
		);
		await new Promise((r) => setTimeout(r, 20));
		assert.deepStrictEqual(seen.sort(), ["t1", "t2", "t3"]);
	});

	it("passes the config through to the delivery function", async () => {
		const calls = [];
		const config = { webhooks: { enabled: true, maxAttempts: 5 } };
		const mw = createWebhookNotifyMiddleware({
			config,
			deliver: async (event, cfg) => {
				calls.push(cfg);
			},
		});
		await mw.wrapModelCall(
			makeRequest([notificationMessage({ task_id: "t1", agent_name: "a", status: "success" })]),
			async () => ({ result: [] }),
		);
		await new Promise((r) => setImmediate(r));
		assert.strictEqual(calls[0], config);
	});
});
