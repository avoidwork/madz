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
 * @param {object} [headers] - Extra headers.
 * @returns {Promise<{status: number, headers: object, body: string}>}
 */
function request(port, method, path, body, headers = {}) {
	return new Promise((resolve, reject) => {
		const opts = {
			hostname: "127.0.0.1",
			port,
			method,
			path,
			headers: { ...headers },
		};
		if (body && !opts.headers["Content-Type"]) {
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

describe("agentProtocol/server", () => {
	let serverInfo;
	let port;

	before(async () => {
		const stubDispatch = async (message) => ({
			content: `Echo: ${message}`,
			interrupted: false,
		});
		serverInfo = createAgentProtocolServer({
			config: {
				allowedOrigins: ["http://localhost:3000"],
				maxBodySize: 1024 * 1024,
				maxConcurrentRuns: 2,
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

	it("GET /ok returns 200 without auth", async () => {
		const res = await request(port, "GET", "/ok");
		assert.strictEqual(res.status, 200);
		const body = JSON.parse(res.body);
		assert.strictEqual(body.status, "ok");
	});

	it("GET /assistants returns assistant list", async () => {
		const res = await request(port, "GET", "/assistants");
		assert.strictEqual(res.status, 200);
		const body = JSON.parse(res.body);
		assert.strictEqual(body.length, 1);
		assert.strictEqual(body[0].assistant_id, "agent");
	});

	it("POST /threads creates a thread", async () => {
		const res = await request(port, "POST", "/threads", {});
		assert.strictEqual(res.status, 200);
		const body = JSON.parse(res.body);
		assert.ok(body.thread_id);
		assert.strictEqual(body.status, "idle");
	});

	it("GET /threads/{id} returns thread", async () => {
		const createRes = await request(port, "POST", "/threads", {});
		const created = JSON.parse(createRes.body);
		const res = await request(port, "GET", `/threads/${created.thread_id}`);
		assert.strictEqual(res.status, 200);
		const body = JSON.parse(res.body);
		assert.strictEqual(body.thread_id, created.thread_id);
	});

	it("GET /threads/{id} returns 404 for unknown", async () => {
		const res = await request(port, "GET", "/threads/nonexistent");
		assert.strictEqual(res.status, 404);
	});

	it("POST /runs/wait executes and returns result", async () => {
		const res = await request(port, "POST", "/runs/wait", {
			assistant_id: "agent",
			input: { messages: [{ role: "user", content: "hello" }] },
		});
		assert.strictEqual(res.status, 200);
		const body = JSON.parse(res.body);
		assert.ok(body.run_id);
		assert.ok(body.thread_id);
		assert.strictEqual(body.status, "success");
		assert.ok(body.values.messages[0].content.includes("hello"));
	});

	it("POST /runs/wait rejects invalid body with 400", async () => {
		const res = await request(port, "POST", "/runs/wait", {
			assistant_id: "",
			input: { messages: [] },
		});
		assert.strictEqual(res.status, 400);
	});

	it("POST /runs/wait rejects wrong content-type with 415", async () => {
		const res = await new Promise((resolve, reject) => {
			const req = httpRequest(
				{
					hostname: "127.0.0.1",
					port,
					method: "POST",
					path: "/runs/wait",
					headers: { "Content-Type": "text/plain" },
				},
				(r) => {
					let data = "";
					r.on("data", (c) => (data += c));
					r.on("end", () => resolve({ status: r.statusCode, body: data }));
				},
			);
			req.on("error", reject);
			req.write("not json");
			req.end();
		});
		assert.strictEqual(res.status, 415);
	});

	it("POST /runs/stream returns SSE response", async () => {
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
					input: { messages: [{ role: "user", content: "stream test" }] },
				}),
			);
			req.end();
		});
		assert.strictEqual(res.status, 200);
		assert.ok(res.headers["content-type"].includes("text/event-stream"));
		assert.ok(res.body.includes("event: metadata"));
		assert.ok(res.body.includes("event: end"));
	});

	it("POST /store/items upserts an item", async () => {
		const res = await request(port, "POST", "/store/items", {
			namespace: ["test"],
			key: "k1",
			value: { x: 1 },
		});
		assert.strictEqual(res.status, 200);
		const body = JSON.parse(res.body);
		assert.strictEqual(body.key, "k1");
	});

	it("POST /store/items/search returns items", async () => {
		const res = await request(port, "POST", "/store/items/search", {
			namespace: ["test"],
		});
		assert.strictEqual(res.status, 200);
		const body = JSON.parse(res.body);
		assert.ok(Array.isArray(body));
		assert.ok(body.length >= 1);
	});

	it("returns 404 for unknown routes", async () => {
		const res = await request(port, "GET", "/unknown");
		assert.strictEqual(res.status, 404);
	});

	it("OPTIONS returns 204 for CORS preflight", async () => {
		const res = await new Promise((resolve, reject) => {
			const req = httpRequest(
				{
					hostname: "127.0.0.1",
					port,
					method: "OPTIONS",
					path: "/runs/wait",
					headers: { Origin: "http://localhost:3000" },
				},
				(r) => {
					r.resume();
					r.on("end", () => resolve({ status: r.statusCode, headers: r.headers }));
				},
			);
			req.on("error", reject);
			req.end();
		});
		assert.strictEqual(res.status, 204);
		assert.ok(res.headers["access-control-allow-origin"]);
	});
});
