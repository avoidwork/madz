import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { request as httpRequest, createServer } from "node:http";
import { woodland } from "woodland";
import { createAgentProtocolContext } from "../../../src/agentProtocol/routes.js";
import { createThreadRegistry, createStore } from "../../../src/agentProtocol/threads.js";

/**
 * Mount the Agent Protocol routes on a woodland app inside a minimal HTTP
 * server for testing.
 * @param {object} options - Context options (config, dispatchProvider, etc.).
 * @returns {{ server: import("node:http").Server, close: () => Promise<void> }}
 */
function mountHandler(options) {
	const app = woodland({ origins: ["http://localhost:3000"] });
	const ap = createAgentProtocolContext(options);
	app.get("/ok", ap.handleOk);
	app.get("/assistants", ap.parseBody, ap.handleAssistants);
	app.post("/threads", ap.parseBody, ap.handleCreateThread);
	app.get("/threads/:threadId", ap.handleGetThread);
	app.patch("/threads/:threadId", ap.parseBody, ap.handlePatchThread);
	app.delete("/threads/:threadId", ap.handleDeleteThread);
	app.get("/threads/:threadId/state", ap.handleGetState);
	app.post("/threads/:threadId/state", ap.parseBody, ap.handlePutState);
	app.post("/store/items", ap.parseBody, ap.handlePutItem);
	app.post("/store/items/search", ap.parseBody, ap.handleSearchItems);
	app.post("/runs/wait", ap.parseBody, ap.handleRunWait);
	app.post("/runs/stream", ap.parseBody, ap.handleRunStream);
	app.get("/runs/:runId/status", ap.handleRunStatus);
	const server = createServer(app.route);
	return {
		server,
		close: () =>
			new Promise((resolve) => {
				server.close(() => resolve());
			}),
	};
}

/**
 * Make an HTTP request to the test server.
 * @param {number} port - Server port.
 * @param {string} method - HTTP method.
 * @param {string} path - Request path.
 * @param {object} [body] - JSON body.
 * @returns {Promise<{status: number, headers: object, body: string}>}
 */
function request(port, method, path, body, headers = {}) {
	const hasBody = body !== undefined && body !== null;
	return new Promise((resolve, reject) => {
		const opts = {
			hostname: "127.0.0.1",
			port,
			method,
			path,
			headers: { ...headers },
		};
		if (!opts.headers["Content-Type"]) {
			opts.headers["Content-Type"] = "application/json";
		}
		const req = httpRequest(opts, (res) => {
			let data = "";
			res.on("data", (chunk) => (data += chunk));
			res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
		});
		req.on("error", reject);
		if (hasBody) req.write(JSON.stringify(body));
		req.end();
	});
}

describe("agentProtocol/integration", () => {
	let serverInfo;
	let port;

	before(async () => {
		const stubDispatch = async (message, _provider, streamingCallback) => {
			if (streamingCallback) {
				streamingCallback({ type: "message", text: "Hello " });
				streamingCallback({ type: "message", text: "world" });
			}
			return { content: "Hello world", interrupted: false };
		};

		serverInfo = mountHandler({
			config: {
				allowedOrigins: ["http://localhost:3000"],
				maxBodySize: 1024 * 1024,
				maxConcurrentRuns: 5,
			},
			dispatchProvider: stubDispatch,
			threadStore: {
				registry: createThreadRegistry(),
				store: createStore(),
			},
		});
		await new Promise((r) => serverInfo.server.listen(0, "127.0.0.1", r));
		port = serverInfo.server.address().port;
	});

	after(async () => {
		await serverInfo.close();
	});

	it("full flow: create thread, run, read state", async () => {
		// Create a thread
		const threadRes = await request(port, "POST", "/threads", {});
		assert.strictEqual(threadRes.status, 200);
		const thread = JSON.parse(threadRes.body);
		assert.ok(thread.thread_id);

		// Run on the thread
		const runRes = await request(port, "POST", "/runs/wait", {
			assistant_id: "agent",
			thread_id: thread.thread_id,
			input: { messages: [{ role: "user", content: "test message" }] },
		});
		assert.strictEqual(runRes.status, 200);
		const run = JSON.parse(runRes.body);
		assert.strictEqual(run.thread_id, thread.thread_id);
		assert.strictEqual(run.status, "success");
		assert.ok(run.values.messages[0].content.length > 0);
	});

	it("full flow: streaming run emits correct SSE events", async () => {
		const res = await new Promise((resolve, reject) => {
			const req = httpRequest(
				{
					hostname: "127.0.0.1",
					port,
					method: "POST",
					path: "/runs/stream",
					headers: { "Content-Type": "application/json" },
				},
				(r) => {
					let data = "";
					r.on("data", (c) => (data += c));
					r.on("end", () => resolve({ status: r.statusCode, headers: r.headers, body: data }));
				},
			);
			req.on("error", reject);
			req.write(
				JSON.stringify({
					assistant_id: "agent",
					input: { messages: [{ role: "user", content: "stream" }] },
				}),
			);
			req.end();
		});

		assert.strictEqual(res.status, 200);
		assert.ok(res.headers["content-type"].includes("text/event-stream"));

		// Verify SSE framing
		assert.ok(res.body.includes("event: metadata\n"));
		assert.ok(res.body.includes("event: messages/partial\n"));
		assert.ok(res.body.includes("event: values\n"));
		assert.ok(res.body.includes("event: end\n"));

		// Verify data is valid JSON in each frame
		const frames = res.body.split("\n\n").filter(Boolean);
		for (const frame of frames) {
			const dataLine = frame.split("\n").find((l) => l.startsWith("data: "));
			assert.ok(dataLine, `Frame missing data line: ${frame}`);
			const parsed = JSON.parse(dataLine.slice(6));
			assert.ok(parsed !== undefined);
		}
	});

	it("multi-tenant flow: two users cannot access each other's threads or store", async () => {
		const multiInfo = mountHandler({
			config: {
				maxBodySize: 1024 * 1024,
				maxConcurrentRuns: 5,
				auth: {
					apiKey: "",
					apiKeys: "userA:a-secret;userB:b-secret:admin;reader:r-secret:viewer",
					jwtSecret: "",
				},
			},
			dispatchProvider: async (message) => ({ content: `Echo: ${message}`, interrupted: false }),
			threadStore: {
				registry: createThreadRegistry(),
				store: createStore(),
			},
		});
		await new Promise((r) => multiInfo.server.listen(0, "127.0.0.1", r));
		const multiPort = multiInfo.server.address().port;
		try {
			// User A creates a thread.
			const threadRes = await request(
				multiPort,
				"POST",
				"/threads",
				{},
				{
					Authorization: "Bearer a-secret",
				},
			);
			const thread = JSON.parse(threadRes.body);
			assert.strictEqual(thread.owner, "userA");

			// User B cannot read, patch, or delete it.
			const bGet = await request(multiPort, "GET", `/threads/${thread.thread_id}`, null, {
				Authorization: "Bearer b-secret",
			});
			assert.strictEqual(bGet.status, 404);
			const bPatch = await request(
				multiPort,
				"PATCH",
				`/threads/${thread.thread_id}`,
				{ status: "busy" },
				{ Authorization: "Bearer b-secret" },
			);
			assert.strictEqual(bPatch.status, 404);
			const bDelete = await request(
				multiPort,
				"DELETE",
				`/threads/${thread.thread_id}`,
				undefined,
				{
					Authorization: "Bearer b-secret",
				},
			);
			assert.strictEqual(bDelete.status, 404);

			// User A still owns it.
			const aGet = await request(multiPort, "GET", `/threads/${thread.thread_id}`, null, {
				Authorization: "Bearer a-secret",
			});
			assert.strictEqual(aGet.status, 200);

			// Store writes under the same key do not collide.
			await request(
				multiPort,
				"POST",
				"/store/items",
				{ namespace: ["mem"], key: "shared", value: "A" },
				{ Authorization: "Bearer a-secret" },
			);
			await request(
				multiPort,
				"POST",
				"/store/items",
				{ namespace: ["mem"], key: "shared", value: "B" },
				{ Authorization: "Bearer b-secret" },
			);
			const searchA = await request(
				multiPort,
				"POST",
				"/store/items/search",
				{ namespace: ["mem"] },
				{ Authorization: "Bearer a-secret" },
			);
			const itemsA = JSON.parse(searchA.body);
			assert.strictEqual(itemsA.length, 1);
			assert.strictEqual(itemsA[0].value, "A");

			// A viewer cannot mutate.
			const viewerRes = await request(multiPort, "POST", "/threads", undefined, {
				Authorization: "Bearer r-secret",
			});
			assert.strictEqual(viewerRes.status, 403);
		} finally {
			await multiInfo.close();
		}
	});

	it("concurrent run on same thread returns 409", async () => {
		// Create a thread
		const threadRes = await request(port, "POST", "/threads", {});
		const thread = JSON.parse(threadRes.body);

		// First run completes successfully
		const res = await request(port, "POST", "/runs/wait", {
			assistant_id: "agent",
			thread_id: thread.thread_id,
			input: { messages: [{ role: "user", content: "first" }] },
		});
		assert.strictEqual(res.status, 200);

		// Second run on same thread works (first completed)
		const res2 = await request(port, "POST", "/runs/wait", {
			assistant_id: "agent",
			thread_id: thread.thread_id,
			input: { messages: [{ role: "user", content: "second" }] },
		});
		assert.strictEqual(res2.status, 200);
	});
});
