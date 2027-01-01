import { describe, it, after } from "node:test";
import assert from "node:assert";
import { createServer } from "node:http";
import { createAcpHttpHandler } from "../../src/acp/httpTransport.js";
import { ErrorCodes } from "../../src/acp/protocol.js";

// ---------------------------------------------------------------------------
// Integration: ACP HTTP route family on the consolidated web server
// ---------------------------------------------------------------------------
// Mounts the ACP route handler on a minimal HTTP server (simulating the
// webRelay's dispatch loop) and exercises the JSON-RPC endpoint end to end:
// initialize, streaming message dispatch, malformed input (400), auth
// failures (401), concurrency limits, request timeout, and SSE client
// disconnects.

const servers = [];

/**
 * Start a minimal HTTP server that dispatches to the ACP route handler.
 * @param {Object} options - Handler options (config included).
 * @returns {Promise<{ baseUrl: string, stop: () => Promise<void> }>}
 */
async function startServer(options) {
	const handler = createAcpHttpHandler(options);
	const server = createServer(async (req, res) => {
		const handled = await handler(req, res);
		if (!handled && !res.writableEnded) {
			res.writeHead(404, { "Content-Type": "application/json" });
			res.end(JSON.stringify({ error: "Not found" }));
		}
	});
	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
	const { port } = server.address();
	const baseUrl = `http://127.0.0.1:${port}`;
	servers.push(server);
	return { baseUrl, stop: () => new Promise((resolve) => server.close(resolve)) };
}

after(async () => {
	for (const server of servers) {
		await new Promise((resolve) => server.close(resolve));
	}
});

/**
 * POST a JSON body to the /acp endpoint.
 * @param {string} baseUrl - The server base URL.
 * @param {string} body - The raw request body.
 * @param {Object} [headers] - Extra request headers.
 * @returns {Promise<Response>}
 */
function postAcp(baseUrl, body, headers = {}) {
	return fetch(`${baseUrl}/acp`, {
		method: "POST",
		headers: { "Content-Type": "application/json", ...headers },
		body,
	});
}

describe("ACP HTTP Route Family (integration)", () => {
	it("responds to initialize over HTTP", async () => {
		const { baseUrl } = await startServer({
			dispatchMessage: async () => ({ content: "", interrupted: false }),
			config: {},
		});

		const res = await postAcp(
			baseUrl,
			JSON.stringify({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} }),
		);
		assert.strictEqual(res.status, 200);
		const json = await res.json();
		assert.strictEqual(json.id, 1);
		assert.strictEqual(json.result.agentName, "madz");
		assert.strictEqual(json.result.protocolVersion, "1.0");
	});

	it("streams notifications and the response for session/message (SSE)", async () => {
		const { baseUrl } = await startServer({
			dispatchMessage: async (content, callback) => {
				callback({ type: "message", text: "hello " });
				callback({ type: "tool_use", name: "test-tool" });
				callback({ type: "message", text: "world" });
				return { content: "hello world", interrupted: false };
			},
			config: {},
		});

		await postAcp(
			baseUrl,
			JSON.stringify({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} }),
		);

		const res = await postAcp(
			baseUrl,
			JSON.stringify({
				jsonrpc: "2.0",
				id: 2,
				method: "acp/session/message",
				params: { sessionId: "s1", content: "hi" },
			}),
		);
		assert.strictEqual(res.status, 200);
		assert.ok(res.headers.get("content-type")?.includes("text/event-stream"));

		const text = await res.text();
		const frames = text
			.split("\n\n")
			.filter(Boolean)
			.map((frame) => {
				const dataLine = frame.split("\n").find((l) => l.startsWith("data: "));
				return dataLine ? JSON.parse(dataLine.slice(6)) : null;
			})
			.filter(Boolean);

		const notifications = frames.filter((f) => f.method);
		assert.strictEqual(notifications.length, 3);
		assert.strictEqual(notifications[0].method, "acp/stream/chunk");
		assert.strictEqual(notifications[1].method, "acp/tool/use");

		const response = frames.find((f) => f.id === 2);
		assert.ok(response, "Expected a terminal response frame");
		assert.strictEqual(response.result.content, "hello world");
	});

	it("returns 400 for malformed JSON", async () => {
		const { baseUrl } = await startServer({
			dispatchMessage: async () => ({ content: "", interrupted: false }),
			config: {},
		});

		const res = await postAcp(baseUrl, "not json at all{{{");
		assert.strictEqual(res.status, 400);
		const json = await res.json();
		assert.strictEqual(json.error.code, ErrorCodes.PARSE_ERROR);
	});

	it("returns 401 when auth is configured and the token is missing or invalid", async () => {
		const { baseUrl } = await startServer({
			dispatchMessage: async () => ({ content: "", interrupted: false }),
			config: { auth: { apiKey: "secret" } },
		});

		const noAuth = await postAcp(
			baseUrl,
			JSON.stringify({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} }),
		);
		assert.strictEqual(noAuth.status, 401);

		const badAuth = await postAcp(
			baseUrl,
			JSON.stringify({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} }),
			{ Authorization: "Bearer wrong" },
		);
		assert.strictEqual(badAuth.status, 401);

		const goodAuth = await postAcp(
			baseUrl,
			JSON.stringify({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} }),
			{ Authorization: "Bearer secret" },
		);
		assert.strictEqual(goodAuth.status, 200);
	});

	it("rate-limits concurrent requests over the limit", async () => {
		const { baseUrl } = await startServer({
			dispatchMessage: async () => {
				await new Promise((r) => setTimeout(r, 200));
				return { content: "slow", interrupted: false };
			},
			config: { maxConcurrentRequests: 1, requestTimeoutMs: 5000 },
		});

		await postAcp(
			baseUrl,
			JSON.stringify({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} }),
		);

		const msg = JSON.stringify({
			jsonrpc: "2.0",
			id: 2,
			method: "acp/session/message",
			params: { sessionId: "s1", content: "hi" },
		});
		const [first, second] = await Promise.all([postAcp(baseUrl, msg), postAcp(baseUrl, msg)]);

		// acp/session/message is a streaming method: both responses are SSE
		// frames, so parse the frames rather than the raw body.
		const parseFrames = async (res) => {
			const text = await res.text();
			return text
				.split("\n\n")
				.filter(Boolean)
				.map((frame) => {
					const dataLine = frame.split("\n").find((l) => l.startsWith("data: "));
					return dataLine ? JSON.parse(dataLine.slice(6)) : null;
				})
				.filter(Boolean);
		};
		const [firstFrames, secondFrames] = await Promise.all([
			parseFrames(first),
			parseFrames(second),
		]);
		const allFrames = [...firstFrames, ...secondFrames];
		const rateLimited = allFrames.find((f) => f.error?.code === ErrorCodes.RATE_LIMITED);
		assert.ok(rateLimited, "Expected a rate-limited response");
	});

	it("returns a TIMEOUT error when the request exceeds requestTimeoutMs", async () => {
		const { baseUrl } = await startServer({
			dispatchMessage: async () => {
				await new Promise((r) => setTimeout(r, 500));
				return { content: "slow", interrupted: false };
			},
			config: { requestTimeoutMs: 50 },
		});

		await postAcp(
			baseUrl,
			JSON.stringify({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} }),
		);

		// acp/session/message is a streaming method: the transport commits the
		// SSE response before dispatch, so the TIMEOUT error arrives as an SSE
		// frame, not a JSON body.
		const res = await postAcp(
			baseUrl,
			JSON.stringify({
				jsonrpc: "2.0",
				id: 2,
				method: "acp/session/message",
				params: { sessionId: "s1", content: "hi" },
			}),
		);
		assert.ok(res.headers.get("content-type")?.includes("text/event-stream"));

		const text = await res.text();
		const frames = text
			.split("\n\n")
			.filter(Boolean)
			.map((frame) => {
				const dataLine = frame.split("\n").find((l) => l.startsWith("data: "));
				return dataLine ? JSON.parse(dataLine.slice(6)) : null;
			})
			.filter(Boolean);

		const errorFrame = frames.find((f) => f.error);
		assert.ok(errorFrame, "Expected an SSE error frame");
		assert.strictEqual(errorFrame.error.code, ErrorCodes.TIMEOUT);
		assert.strictEqual(errorFrame.id, 2);
	});

	it("survives an SSE client disconnect mid-stream", async () => {
		let dispatchStarted;
		const started = new Promise((resolve) => {
			dispatchStarted = resolve;
		});
		const { baseUrl } = await startServer({
			dispatchMessage: async (content, callback) => {
				callback({ type: "message", text: "first " });
				dispatchStarted();
				await new Promise((r) => setTimeout(r, 200));
				callback({ type: "message", text: "second" });
				return { content: "first second", interrupted: false };
			},
			config: {},
		});

		await postAcp(
			baseUrl,
			JSON.stringify({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} }),
		);

		const controller = new AbortController();
		const res = fetch(`${baseUrl}/acp`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				jsonrpc: "2.0",
				id: 2,
				method: "acp/session/message",
				params: { sessionId: "s1", content: "hi" },
			}),
			signal: controller.signal,
		});

		// Wait for dispatch to start, then abort the client.
		await started;
		controller.abort();

		try {
			await res;
		} catch {
			// Expected: abort error
		}

		// The server should not crash — verify it still responds.
		const healthRes = await postAcp(
			baseUrl,
			JSON.stringify({ jsonrpc: "2.0", id: 3, method: "acp/initialize", params: {} }),
		);
		assert.strictEqual(healthRes.status, 200);
	});

	it("returns 404 for non-/acp paths", async () => {
		const { baseUrl } = await startServer({
			dispatchMessage: async () => ({ content: "", interrupted: false }),
			config: {},
		});

		const res = await fetch(`${baseUrl}/other`, { method: "POST" });
		assert.strictEqual(res.status, 404);
	});
});
