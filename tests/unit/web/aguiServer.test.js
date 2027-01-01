import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { createAguiServer } from "../../../src/web/aguiServer.js";
import { request } from "node:http";

/**
 * Make an HTTP request to the server and return the response.
 * @param {number} port - Server port.
 * @param {string} method - HTTP method.
 * @param {string} path - Request path.
 * @param {Object} [body] - JSON body for POST.
 * @param {Object} [headers] - Additional headers.
 * @returns {Promise<{status: number, headers: Object, body: string}>}
 */
function httpReq(port, method, path, body, headers = {}) {
	return new Promise((resolve, reject) => {
		const opts = {
			hostname: "127.0.0.1",
			port,
			method,
			path,
			headers: { ...headers },
		};
		if (body) {
			const json = JSON.stringify(body);
			opts.headers["Content-Type"] = "application/json";
			opts.headers["Content-Length"] = Buffer.byteLength(json);
		}
		const req = request(opts, (res) => {
			const chunks = [];
			res.on("data", (chunk) => chunks.push(chunk));
			res.on("end", () =>
				resolve({
					status: res.statusCode,
					headers: res.headers,
					body: Buffer.concat(chunks).toString(),
				}),
			);
		});
		req.on("error", reject);
		if (body) req.write(JSON.stringify(body));
		req.end();
	});
}

describe("aguiServer", () => {
	let serverHandle;
	let port;

	beforeEach(async () => {
		const mockDispatch = async (message, _provider, streamingCallback) => {
			if (streamingCallback) {
				streamingCallback({ type: "message", text: "Hello from agent", id: "m1" });
			}
			return { content: "Hello from agent", interrupted: false };
		};

		const mockResume = async (answer, streamingCallback) => {
			if (streamingCallback) {
				streamingCallback({ type: "message", text: "Resumed", id: "m2" });
			}
			return { content: "Resumed", interrupted: false };
		};

		const mockGetState = async () => ({ todos: ["task1"], messages: 5 });

		serverHandle = createAguiServer({
			config: {
				enabled: true,
				port: 0, // random port
				host: "127.0.0.1",
				allowedOrigins: ["http://localhost:3000", "http://example.com"],
				maxConnections: 5,
			},
			dispatchProvider: mockDispatch,
			resumeProvider: mockResume,
			getState: mockGetState,
		});

		await new Promise((resolve) => {
			serverHandle.server.listen(0, "127.0.0.1", () => {
				port = serverHandle.server.address().port;
				resolve();
			});
		});
	});

	afterEach(async () => {
		await serverHandle.close();
	});

	describe("GET /agui/health", () => {
		it("returns 200 with status ok", async () => {
			const res = await httpReq(port, "GET", "/agui/health");
			assert.strictEqual(res.status, 200);
			const body = JSON.parse(res.body);
			assert.strictEqual(body.status, "ok");
			assert.strictEqual(body.activeConnections, 0);
		});
	});

	describe("POST /agui", () => {
		it("returns SSE stream with RUN_STARTED and RUN_FINISHED", async () => {
			const res = await httpReq(port, "POST", "/agui", {
				message: "test message",
			});
			assert.strictEqual(res.status, 200);
			assert.ok(res.headers["content-type"].includes("text/event-stream"));

			// Parse SSE events
			const events = res.body
				.split("\n\n")
				.filter((block) => block.startsWith("data: "))
				.map((block) => JSON.parse(block.slice(6)));

			assert.ok(events.length >= 2);
			assert.strictEqual(events[0].type, "RUN_STARTED");
			assert.strictEqual(events[events.length - 1].type, "RUN_FINISHED");
		});

		it("includes TEXT_MESSAGE events for agent output", async () => {
			const res = await httpReq(port, "POST", "/agui", {
				message: "test",
			});
			const events = res.body
				.split("\n\n")
				.filter((block) => block.startsWith("data: "))
				.map((block) => JSON.parse(block.slice(6)));

			const msgStart = events.find((e) => e.type === "TEXT_MESSAGE_START");
			const msgContent = events.find((e) => e.type === "TEXT_MESSAGE_CONTENT");
			assert.ok(msgStart, "Should have TEXT_MESSAGE_START");
			assert.ok(msgContent, "Should have TEXT_MESSAGE_CONTENT");
			assert.strictEqual(msgContent.delta, "Hello from agent");
		});

		it("includes STATE_SNAPSHOT when getState is available", async () => {
			const res = await httpReq(port, "POST", "/agui", {
				message: "test",
			});
			const events = res.body
				.split("\n\n")
				.filter((block) => block.startsWith("data: "))
				.map((block) => JSON.parse(block.slice(6)));

			const snapshot = events.find((e) => e.type === "STATE_SNAPSHOT");
			assert.ok(snapshot, "Should have STATE_SNAPSHOT");
			assert.deepStrictEqual(snapshot.snapshot, { todos: ["task1"], messages: 5 });
		});

		it("returns 400 for missing message", async () => {
			const res = await httpReq(port, "POST", "/agui", {});
			assert.strictEqual(res.status, 400);
			const body = JSON.parse(res.body);
			assert.ok(body.error.includes("message"));
		});

		it("returns 400 for invalid JSON", async () => {
			const res = await new Promise((resolve, reject) => {
				const req = request(
					{
						hostname: "127.0.0.1",
						port,
						method: "POST",
						path: "/agui",
						headers: { "Content-Type": "application/json" },
					},
					(r) => {
						const chunks = [];
						r.on("data", (c) => chunks.push(c));
						r.on("end", () =>
							resolve({
								status: r.statusCode,
								body: Buffer.concat(chunks).toString(),
							}),
						);
					},
				);
				req.on("error", reject);
				req.write("not json{{{");
				req.end();
			});
			assert.strictEqual(res.status, 400);
		});

		it("handles resume requests", async () => {
			const res = await httpReq(port, "POST", "/agui", {
				resume: "user answer",
			});
			assert.strictEqual(res.status, 200);
			const events = res.body
				.split("\n\n")
				.filter((block) => block.startsWith("data: "))
				.map((block) => JSON.parse(block.slice(6)));

			const msgContent = events.find((e) => e.type === "TEXT_MESSAGE_CONTENT");
			assert.ok(msgContent);
			assert.strictEqual(msgContent.delta, "Resumed");
		});
	});

	describe("CORS", () => {
		it("responds to OPTIONS preflight", async () => {
			const res = await httpReq(port, "OPTIONS", "/agui", null, {
				Origin: "http://localhost:3000",
			});
			assert.strictEqual(res.status, 204);
			assert.strictEqual(res.headers["access-control-allow-origin"], "http://localhost:3000");
		});

		it("does not set CORS headers for disallowed origins", async () => {
			const res = await httpReq(port, "OPTIONS", "/agui", null, {
				Origin: "http://evil.com",
			});
			assert.strictEqual(res.status, 204);
			assert.strictEqual(res.headers["access-control-allow-origin"], undefined);
		});
	});

	describe("404 handling", () => {
		it("returns 404 for unknown paths", async () => {
			const res = await httpReq(port, "GET", "/unknown");
			assert.strictEqual(res.status, 404);
		});
	});
});
