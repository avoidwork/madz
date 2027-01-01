import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { registerAguiRoutes } from "../../../src/web/aguiServer.js";
import { createServer, request } from "node:http";
import { woodland } from "woodland";

/**
 * Mount the AG-UI routes on a woodland app inside a minimal HTTP server.
 * @param {Object} options - Registrar options (config, dispatchProvider, etc.).
 * @returns {{ server: import("node:http").Server, close: () => Promise<void> }}
 */
function mountHandler(options) {
	const app = woodland({ origins: ["http://localhost:3000"] });
	registerAguiRoutes(app, options);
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

		serverHandle = mountHandler({
			config: {
				enabled: true,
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
		// CORS is woodland's job, not the route handlers': woodland owns the
		// Origin allowlist, the Access-Control-* headers, and the preflight
		// reply. These tests assert woodland answers preflight correctly for
		// the registered AG-UI routes.
		it("answers OPTIONS preflight for an allowed origin", async () => {
			const res = await httpReq(port, "OPTIONS", "/agui", null, {
				Origin: "http://localhost:3000",
			});
			assert.strictEqual(res.status, 204);
			assert.strictEqual(res.headers["access-control-allow-origin"], "http://localhost:3000");
		});

		it("denies OPTIONS preflight for a disallowed origin", async () => {
			const res = await httpReq(port, "OPTIONS", "/agui", null, {
				Origin: "http://evil.com",
			});
			assert.strictEqual(res.status, 403);
			assert.strictEqual(res.headers["access-control-allow-origin"], undefined);
		});
	});

	describe("route matching", () => {
		it("returns 404 for unknown paths", async () => {
			const res = await httpReq(port, "GET", "/unknown");
			assert.strictEqual(res.status, 404);
		});

		it("does not handle OPTIONS on non-AG-UI paths", async () => {
			// The handler returns false for OPTIONS outside /agui so the server
			// can dispatch to other route families; the test mount 404s it.
			const res = await httpReq(port, "OPTIONS", "/other", null, {
				Origin: "http://localhost:3000",
			});
			assert.strictEqual(res.status, 404);
		});
	});

	describe("POST /agui/stream", () => {
		/**
		 * Parse an SSE body into { id, data } frames.
		 * @param {string} body - The raw SSE body.
		 * @returns {Array<{id: number, data: Object}>} The parsed frames.
		 */
		function parseFrames(body) {
			return body
				.split("\n\n")
				.filter((block) => block.startsWith("id: "))
				.map((block) => {
					const lines = block.split("\n");
					return {
						id: Number(lines[0].slice(4)),
						data: JSON.parse(lines[1].slice(6)),
					};
				});
		}

		it("returns SSE stream with metadata, messages, and end", async () => {
			const res = await httpReq(port, "POST", "/agui/stream", {
				message: "test message",
			});
			assert.strictEqual(res.status, 200);
			assert.ok(res.headers["content-type"].includes("text/event-stream"));

			const frames = parseFrames(res.body);
			assert.ok(frames.length >= 3);
			assert.strictEqual(frames[0].data.type, "metadata");
			const messages = frames.find((f) => f.data.type === "messages");
			assert.ok(messages, "Should have a messages part");
			assert.strictEqual(messages.data.messages[0].content, "Hello from agent");
			assert.strictEqual(frames[frames.length - 1].data.type, "end");
		});

		it("assigns monotonic increasing event ids", async () => {
			const res = await httpReq(port, "POST", "/agui/stream", {
				message: "test",
			});
			const frames = parseFrames(res.body);
			const ids = frames.map((f) => f.id);
			for (let i = 1; i < ids.length; i++) {
				assert.strictEqual(ids[i], ids[i - 1] + 1, `ids should increase by one: ${ids}`);
			}
		});

		it("includes values snapshot and updates delta when getState is available", async () => {
			const res = await httpReq(port, "POST", "/agui/stream", {
				message: "test",
			});
			const frames = parseFrames(res.body);
			const values = frames.find((f) => f.data.type === "values");
			assert.ok(values, "Should have a values part");
			assert.deepStrictEqual(values.data.values, { todos: ["task1"], messages: 5 });
			const updates = frames.find((f) => f.data.type === "updates");
			assert.ok(updates, "Should have an updates part");
			assert.ok(Array.isArray(updates.data.updates));
		});

		it("returns 400 for missing message", async () => {
			const res = await httpReq(port, "POST", "/agui/stream", {});
			assert.strictEqual(res.status, 400);
			const body = JSON.parse(res.body);
			assert.ok(body.error.includes("message"));
		});

		it("handles resume requests", async () => {
			const res = await httpReq(port, "POST", "/agui/stream", {
				resume: "user answer",
			});
			assert.strictEqual(res.status, 200);
			const frames = parseFrames(res.body);
			const messages = frames.find((f) => f.data.type === "messages");
			assert.ok(messages);
			assert.strictEqual(messages.data.messages[0].content, "Resumed");
		});

		it("returns 429 when max connections is reached", async () => {
			// A dedicated server with maxConnections: 1 and a dispatch that never
			// resolves, so the held stream keeps its connection slot occupied.
			const limited = mountHandler({
				config: {
					enabled: true,
					maxConnections: 1,
					allowedOrigins: ["http://localhost:3000"],
				},
				dispatchProvider: () => new Promise(() => {}),
			});
			await new Promise((resolve) => {
				limited.server.listen(0, "127.0.0.1", resolve);
			});
			const limitedPort = limited.server.address().port;

			try {
				// Hold the single connection open.
				const held = await new Promise((resolve) => {
					const req = request(
						{
							hostname: "127.0.0.1",
							port: limitedPort,
							method: "POST",
							path: "/agui/stream",
							headers: { "Content-Type": "application/json" },
						},
						(r) => {
							r.once("data", () => resolve(req));
						},
					);
					req.on("error", () => {});
					req.write(JSON.stringify({ message: "hold" }));
					req.end();
				});

				const res = await httpReq(limitedPort, "POST", "/agui/stream", {
					message: "one too many",
				});
				assert.strictEqual(res.status, 429);

				held.destroy();
			} finally {
				await limited.close();
			}
		});

		it("releases the connection slot when the client disconnects", async () => {
			// Open a stream and destroy the request after the first event.
			await new Promise((resolve) => {
				const req = request(
					{
						hostname: "127.0.0.1",
						port,
						method: "POST",
						path: "/agui/stream",
						headers: { "Content-Type": "application/json" },
					},
					(r) => {
						r.once("data", () => {
							req.destroy();
							resolve();
						});
					},
				);
				req.on("error", () => resolve());
				req.on("close", () => resolve());
				req.write(JSON.stringify({ message: "disconnect" }));
				req.end();
			});

			// Give the server a moment to process the close, then the slot is free.
			await new Promise((resolve) => setTimeout(resolve, 100));
			const health = await httpReq(port, "GET", "/agui/health");
			const body = JSON.parse(health.body);
			assert.strictEqual(body.activeConnections, 0);
		});
	});

	describe("POST /agui/stream disabled", () => {
		let disabledHandle;
		let disabledPort;

		beforeEach(async () => {
			disabledHandle = mountHandler({
				config: {
					enabled: true,
					streamEnabled: false,
					allowedOrigins: ["http://localhost:3000"],
					maxConnections: 5,
				},
				dispatchProvider: async () => ({ content: "", interrupted: false }),
			});
			await new Promise((resolve) => {
				disabledHandle.server.listen(0, "127.0.0.1", () => {
					disabledPort = disabledHandle.server.address().port;
					resolve();
				});
			});
		});

		afterEach(async () => {
			await disabledHandle.close();
		});

		it("returns 404 when streamEnabled is false", async () => {
			const res = await httpReq(disabledPort, "POST", "/agui/stream", {
				message: "test",
			});
			assert.strictEqual(res.status, 404);
		});
	});
});
