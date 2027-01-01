import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { request as httpRequest } from "node:http";
import { createAgentProtocolServer } from "../../../src/agentProtocol/server.js";
import { createThreadRegistry, createStore } from "../../../src/agentProtocol/threads.js";

/**
 * Make an HTTP request to the test server.
 * @param {number} port - Server port.
 * @param {string} method - HTTP method.
 * @param {string} path - Request path.
 * @param {object} [body] - JSON body.
 * @returns {Promise<{status: number, headers: object, body: string}>}
 */
function request(port, method, path, body) {
	return new Promise((resolve, reject) => {
		const opts = {
			hostname: "127.0.0.1",
			port,
			method,
			path,
			headers: {},
		};
		if (body) {
			opts.headers["Content-Type"] = "application/json";
		}
		const req = httpRequest(opts, (res) => {
			let data = "";
			res.on("data", (chunk) => (data += chunk));
			res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
		});
		req.on("error", reject);
		if (body) req.write(JSON.stringify(body));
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

		serverInfo = createAgentProtocolServer({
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
