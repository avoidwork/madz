import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert";
import { createServer } from "node:http";
import { HumanMessage } from "@langchain/core/messages";
import { Command } from "@langchain/langgraph";
import { createAsyncSubAgentMiddleware } from "deepagents";
import { createWebhookNotifyMiddleware } from "../../src/agent/webhookNotifyMiddleware.js";
import { createAsyncSubagentDefinitions } from "../../src/agent/asyncSubagents.js";

/**
 * Integration test for async subagent dispatch and webhook completion
 * (issue #2921).
 *
 * Phase 1 — dispatch: the deepagents SDK's `createAsyncSubAgentMiddleware`
 * (auto-wired by the orchestrator for definitions carrying `graphId`) is run
 * against a mock Agent Protocol server. `start_async_task` must launch a
 * background run (thread + run created on the mock) and return control
 * immediately. Edge cases: unreachable server (graceful failure string, no
 * throw), concurrent dispatches (independent tasks).
 *
 * Phase 2 — completion: a terminal-state notification (the shape the SDK's
 * `pull()` injects into state before the model call) is fed through the
 * production `createWebhookNotifyMiddleware` against a local webhook receiver.
 * This proves the async path does NOT bypass the model-call window the
 * middleware observes — no additional hook is needed (design.md D5).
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

/** Run one model call through a fresh webhook middleware instance. */
async function runHook(config, messages) {
	const mw = createWebhookNotifyMiddleware({ config });
	await mw.wrapModelCall(makeRequest(messages), async () => ({ result: [] }));
	// Let fire-and-forget deliveries settle.
	await new Promise((r) => setTimeout(r, 150));
}

/** Extract the async task record from a `start_async_task` Command result. */
function taskFromCommand(result) {
	assert.ok(result instanceof Command, "start_async_task should return a Command");
	return result.update?.asyncTasks;
}

describe("async subagent dispatch integration", () => {
	let server;
	let baseUrl;
	let requests;
	let threadCounter;
	let runCounter;
	let failThreadCreate;

	before(async () => {
		requests = [];
		threadCounter = 0;
		runCounter = 0;
		failThreadCreate = false;
		server = createServer((req, res) => {
			let body = "";
			req.on("data", (chunk) => {
				body += chunk;
			});
			req.on("end", () => {
				requests.push({ method: req.method, url: req.url, body });
				const send = (status, payload) => {
					res.statusCode = status;
					res.setHeader("Content-Type", "application/json");
					res.end(JSON.stringify(payload));
				};
				// POST /threads — create a thread.
				if (req.method === "POST" && req.url === "/threads") {
					if (failThreadCreate) {
						send(500, { detail: "boom" });
						return;
					}
					threadCounter += 1;
					send(200, { thread_id: `thread-${threadCounter}`, status: "idle" });
					return;
				}
				// POST /threads/:id/runs — create a run.
				const runCreate = /^\/threads\/([^/]+)\/runs$/.exec(req.url);
				if (req.method === "POST" && runCreate) {
					runCounter += 1;
					send(200, {
						run_id: `run-${runCounter}`,
						thread_id: runCreate[1],
						assistant_id: JSON.parse(body || "{}").assistant_id ?? "agent",
						status: "pending",
					});
					return;
				}
				send(404, { detail: "not found" });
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
		requests = [];
		failThreadCreate = false;
	});

	/** Build the SDK middleware from validated madz definitions. */
	function buildMiddleware(config, expectedCount = 1) {
		const definitions = createAsyncSubagentDefinitions(config);
		assert.strictEqual(definitions.length, expectedCount);
		return createAsyncSubAgentMiddleware({ asyncSubAgents: definitions });
	}

	/** Invoke a tool by name from the middleware's tool list. */
	function findTool(middleware, name) {
		const tool = middleware.tools.find((t) => t.name === name);
		assert.ok(tool, `middleware should provide ${name}`);
		return tool;
	}

	it("launches a background run against the mock server via start_async_task", async () => {
		const middleware = buildMiddleware({
			subAgentsAsync: { researcher: { graphId: "research-agent", url: baseUrl } },
		});
		const start = findTool(middleware, "start_async_task");
		const result = await start.invoke(
			{ agentName: "researcher", description: "Research the topic" },
			{ state: { messages: [] }, config: {} },
		);
		const tasks = taskFromCommand(result);
		const task = Object.values(tasks)[0];
		assert.strictEqual(task.agentName, "researcher");
		assert.strictEqual(task.status, "running");
		assert.ok(task.runId, "task should carry the created run id");

		// The mock server saw a thread create and a run create for that thread.
		const threadCreate = requests.find((r) => r.method === "POST" && r.url === "/threads");
		assert.ok(threadCreate, "expected POST /threads");
		const runCreate = requests.find(
			(r) => r.method === "POST" && r.url === `/threads/${task.threadId}/runs`,
		);
		assert.ok(runCreate, "expected POST /threads/:id/runs");
		const runBody = JSON.parse(runCreate.body);
		assert.strictEqual(runBody.assistant_id, "research-agent");
	});

	it("returns a graceful failure string when the server is unreachable", async () => {
		// Port 1 on loopback: nothing listens there, connection is refused.
		const middleware = buildMiddleware({
			subAgentsAsync: { dead: { graphId: "g", url: "http://127.0.0.1:1" } },
		});
		const start = findTool(middleware, "start_async_task");
		const result = await start.invoke(
			{ agentName: "dead", description: "Do work" },
			{ state: { messages: [] }, config: {} },
		);
		assert.strictEqual(typeof result, "string");
		assert.match(result, /Failed to launch async subagent/);
	});

	it("tracks concurrent dispatches independently", async () => {
		const middleware = buildMiddleware(
			{
				subAgentsAsync: {
					workerA: { graphId: "graph-a", url: baseUrl },
					workerB: { graphId: "graph-b", url: baseUrl },
				},
			},
			2,
		);
		const start = findTool(middleware, "start_async_task");
		const runtime = { state: { messages: [] }, config: {} };
		const [first, second] = await Promise.all([
			start.invoke({ agentName: "workerA", description: "Task A" }, runtime),
			start.invoke({ agentName: "workerB", description: "Task B" }, runtime),
		]);
		const taskA = Object.values(taskFromCommand(first))[0];
		const taskB = Object.values(taskFromCommand(second))[0];
		assert.notStrictEqual(taskA.taskId, taskB.taskId);
		assert.notStrictEqual(taskA.runId, taskB.runId);
		assert.strictEqual(taskA.agentName, "workerA");
		assert.strictEqual(taskB.agentName, "workerB");
	});

	it("delivers the completion webhook for a terminal notification (no hook needed)", async () => {
		// The SDK's pull() injects terminal notifications into state before the
		// model call; the production middleware must observe them in the
		// model-call window and deliver.
		let received = [];
		const receiver = createServer((req, res) => {
			let body = "";
			req.on("data", (chunk) => {
				body += chunk;
			});
			req.on("end", () => {
				received.push({ url: req.url, body });
				res.statusCode = 200;
				res.end("ok");
			});
		});
		await new Promise((resolve) => receiver.listen(0, "127.0.0.1", resolve));
		const receiverUrl = `http://127.0.0.1:${receiver.address().port}`;

		try {
			const config = {
				// No api.allowlist: an empty allowlist permits any http/https URL
				// (scheme check only), matching webhook delivery semantics.
				webhooks: {
					enabled: true,
					timeout: 2000,
					maxAttempts: 1,
					endpoints: { main: { url: `${receiverUrl}/hook`, events: ["*"] } },
				},
			};
			await runHook(config, [
				notificationMessage({
					task_id: "thread-1",
					agent_name: "researcher",
					status: "success",
					run_id: "run-1",
				}),
			]);
			assert.strictEqual(received.length, 1);
			const payload = JSON.parse(received[0].body);
			assert.strictEqual(payload.event, "completed");
			assert.strictEqual(payload.taskId, "thread-1");
			assert.strictEqual(payload.agentName, "researcher");
		} finally {
			await new Promise((resolve) => receiver.close(resolve));
		}
	});

	it("delivers nothing when webhooks are disabled (notifyParent off path)", async () => {
		let received = [];
		const receiver = createServer((req, res) => {
			req.on("data", () => {});
			req.on("end", () => {
				received.push(req.url);
				res.statusCode = 200;
				res.end("ok");
			});
		});
		await new Promise((resolve) => receiver.listen(0, "127.0.0.1", resolve));
		const receiverUrl = `http://127.0.0.1:${receiver.address().port}`;

		try {
			const config = {
				webhooks: {
					enabled: false,
					endpoints: { main: { url: `${receiverUrl}/hook`, events: ["*"] } },
				},
			};
			await runHook(config, [
				notificationMessage({ task_id: "t9", agent_name: "a", status: "success" }),
			]);
			assert.strictEqual(received.length, 0);
		} finally {
			await new Promise((resolve) => receiver.close(resolve));
		}
	});
});
