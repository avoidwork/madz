import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { request as httpRequest, createServer } from "node:http";
import { registerAgentProtocolRoutes } from "../../../src/agentProtocol/server.js";
import { createThreadRegistry, createStore } from "../../../src/agentProtocol/threads.js";
import { woodland } from "woodland";

/**
 * Mount the Agent Protocol routes on a woodland app inside a minimal HTTP server.
 * @param {object} options - Registrar options (config, dispatchProvider, etc.).
 * @returns {{ server: import("node:http").Server, close: () => Promise<void> }}
 */
function mountHandler(options) {
	const app = woodland({ origins: ["http://localhost:3000"] });
	registerAgentProtocolRoutes(app, options);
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
 * @param {object} [headers] - Extra headers.
 * @returns {Promise<{status: number, headers: object, body: string}>}
 */
function request(port, method, path, body, headers = {}) {
	const hasBody = body !== undefined && body !== null;
	// Requests without an explicit Authorization default to the legacy single
	// key so the original unauthenticated test cases keep working.
	const merged = { Authorization: "Bearer legacy-key", ...headers };
	return new Promise((resolve, reject) => {
		const opts = {
			hostname: "127.0.0.1",
			port,
			method,
			path,
			headers: { ...merged, ...headers },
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

describe("agentProtocol/server", () => {
	let serverInfo;
	let port;

	before(async () => {
		const stubDispatch = async (message) => ({
			content: `Echo: ${message}`,
			interrupted: false,
		});
		serverInfo = mountHandler({
			config: {
				allowedOrigins: ["http://localhost:3000"],
				maxBodySize: 1024 * 1024,
				maxConcurrentRuns: 2,
				auth: {
					apiKey: "legacy-key",
					apiKeys: "alice:alice-secret;bob:bob-secret:admin;viewer:viewer-secret:viewer",
					jwtSecret: "",
				},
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
					headers: { "Content-Type": "text/plain", Authorization: "Bearer legacy-key" },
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
					headers: { "Content-Type": "application/json", Authorization: "Bearer legacy-key" },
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

	it("POST /threads tags the thread with the authenticated owner", async () => {
		const res = await request(
			port,
			"POST",
			"/threads",
			{},
			{
				Authorization: "Bearer alice-secret",
			},
		);
		assert.strictEqual(res.status, 200);
		const body = JSON.parse(res.body);
		assert.strictEqual(body.owner, "alice");
	});

	it("GET /threads/{id} returns 404 for another user's thread", async () => {
		const createRes = await request(
			port,
			"POST",
			"/threads",
			{},
			{
				Authorization: "Bearer alice-secret",
			},
		);
		const created = JSON.parse(createRes.body);
		const res = await request(port, "GET", `/threads/${created.thread_id}`, null, {
			Authorization: "Bearer bob-secret",
		});
		assert.strictEqual(res.status, 404);
	});

	it("PATCH /threads/{id} returns 404 for another user's thread", async () => {
		const createRes = await request(
			port,
			"POST",
			"/threads",
			{},
			{
				Authorization: "Bearer alice-secret",
			},
		);
		const created = JSON.parse(createRes.body);
		const res = await request(
			port,
			"PATCH",
			`/threads/${created.thread_id}`,
			{ status: "busy" },
			{ Authorization: "Bearer bob-secret" },
		);
		assert.strictEqual(res.status, 404);
		const getRes = await request(port, "GET", `/threads/${created.thread_id}`, null, {
			Authorization: "Bearer alice-secret",
		});
		assert.strictEqual(getRes.status, 200);
		assert.strictEqual(JSON.parse(getRes.body).status, "idle");
	});

	it("DELETE /threads/{id} returns 404 for another user's thread", async () => {
		const createRes = await request(
			port,
			"POST",
			"/threads",
			{},
			{
				Authorization: "Bearer alice-secret",
			},
		);
		const created = JSON.parse(createRes.body);
		const res = await request(port, "DELETE", `/threads/${created.thread_id}`, undefined, {
			Authorization: "Bearer bob-secret",
		});
		assert.strictEqual(res.status, 404);
		const getRes = await request(port, "GET", `/threads/${created.thread_id}`, null, {
			Authorization: "Bearer alice-secret",
		});
		assert.strictEqual(getRes.status, 200);
	});

	it("POST /runs/wait on a foreign thread creates a fresh thread", async () => {
		const createRes = await request(
			port,
			"POST",
			"/threads",
			{},
			{
				Authorization: "Bearer alice-secret",
			},
		);
		const aliceThread = JSON.parse(createRes.body);
		const res = await request(
			port,
			"POST",
			"/runs/wait",
			{
				assistant_id: "agent",
				thread_id: aliceThread.thread_id,
				input: { messages: [{ role: "user", content: "hi" }] },
			},
			{ Authorization: "Bearer bob-secret" },
		);
		assert.strictEqual(res.status, 200);
		const body = JSON.parse(res.body);
		assert.notStrictEqual(body.thread_id, aliceThread.thread_id);
		const aliceGet = await request(port, "GET", `/threads/${aliceThread.thread_id}`, null, {
			Authorization: "Bearer alice-secret",
		});
		assert.strictEqual(aliceGet.status, 200);
	});

	it("store items are scoped per user", async () => {
		const putA = await request(
			port,
			"POST",
			"/store/items",
			{ namespace: ["mem"], key: "k", value: "from-alice" },
			{ Authorization: "Bearer alice-secret" },
		);
		assert.strictEqual(putA.status, 200);
		const putB = await request(
			port,
			"POST",
			"/store/items",
			{ namespace: ["mem"], key: "k", value: "from-bob" },
			{ Authorization: "Bearer bob-secret" },
		);
		assert.strictEqual(putB.status, 200);
		const searchA = await request(
			port,
			"POST",
			"/store/items/search",
			{ namespace: ["mem"] },
			{ Authorization: "Bearer alice-secret" },
		);
		const itemsA = JSON.parse(searchA.body);
		assert.strictEqual(itemsA.length, 1);
		assert.strictEqual(itemsA[0].value, "from-alice");
		const searchB = await request(
			port,
			"POST",
			"/store/items/search",
			{ namespace: ["mem"] },
			{ Authorization: "Bearer bob-secret" },
		);
		const itemsB = JSON.parse(searchB.body);
		assert.strictEqual(itemsB.length, 1);
		assert.strictEqual(itemsB[0].value, "from-bob");
	});

	it("viewer is denied mutations with 403", async () => {
		const res = await request(port, "POST", "/threads", undefined, {
			Authorization: "Bearer viewer-secret",
		});
		assert.strictEqual(res.status, 403);
	});

	it("viewer gets 404 (not 403) on another user's thread", async () => {
		const createRes = await request(
			port,
			"POST",
			"/threads",
			{},
			{
				Authorization: "Bearer alice-secret",
			},
		);
		const created = JSON.parse(createRes.body);
		const res = await request(port, "GET", `/threads/${created.thread_id}`, null, {
			Authorization: "Bearer viewer-secret",
		});
		assert.strictEqual(res.status, 404);
	});

	it("member is denied thread deletion with 403", async () => {
		const createRes = await request(
			port,
			"POST",
			"/threads",
			{},
			{
				Authorization: "Bearer alice-secret",
			},
		);
		const created = JSON.parse(createRes.body);
		const res = await request(port, "DELETE", `/threads/${created.thread_id}`, undefined, {
			Authorization: "Bearer alice-secret",
		});
		assert.strictEqual(res.status, 403);
		const getRes = await request(port, "GET", `/threads/${created.thread_id}`, null, {
			Authorization: "Bearer alice-secret",
		});
		assert.strictEqual(getRes.status, 200);
	});

	it("admin deletes their own thread", async () => {
		const createRes = await request(
			port,
			"POST",
			"/threads",
			{},
			{
				Authorization: "Bearer bob-secret",
			},
		);
		const created = JSON.parse(createRes.body);
		const res = await request(port, "DELETE", `/threads/${created.thread_id}`, undefined, {
			Authorization: "Bearer bob-secret",
		});
		assert.strictEqual(res.status, 200);
		assert.strictEqual(JSON.parse(res.body).status, "deleted");
	});

	it("lets woodland answer OPTIONS preflight", async () => {
		// CORS is woodland's job: no route is registered for OPTIONS, so
		// woodland's built-in preflight handler replies 204 with the
		// Access-Control-* headers from its `origins` allowlist. The allowlist
		// behaviour itself is covered by
		// tests/integration/web-surface-consolidation.test.js.
		const res = await new Promise((resolve, reject) => {
			const req = httpRequest(
				{
					hostname: "127.0.0.1",
					port,
					method: "OPTIONS",
					path: "/runs/wait",
					headers: {
						Origin: "http://localhost:3000",
						Authorization: "Bearer legacy-key",
					},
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
		assert.strictEqual(res.headers["access-control-allow-origin"], "http://localhost:3000");
	});
});
