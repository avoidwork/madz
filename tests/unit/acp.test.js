import { describe, it, beforeEach } from "node:test";
import assert from "node:assert";
import { PassThrough } from "node:stream";
import { createAcpServer } from "../../src/acp/server.js";
import {
	validateMessage,
	buildResponse,
	buildErrorResponse,
	buildNotification,
	ErrorCodes,
} from "../../src/acp/protocol.js";

describe("ACP Protocol", () => {
	describe("validateMessage", () => {
		it("accepts a valid JSON-RPC request", () => {
			const msg = { jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} };
			const result = validateMessage(msg);
			assert.strictEqual(result.valid, true);
			assert.strictEqual(result.message.method, "acp/initialize");
		});

		it("accepts a valid notification (no id)", () => {
			const msg = { jsonrpc: "2.0", method: "acp/stream/chunk", params: { text: "hi" } };
			const result = validateMessage(msg);
			assert.strictEqual(result.valid, true);
		});

		it("rejects non-object input", () => {
			const result = validateMessage("not an object");
			assert.strictEqual(result.valid, false);
			assert.ok(result.error.includes("must be an object"));
		});

		it("rejects null", () => {
			const result = validateMessage(null);
			assert.strictEqual(result.valid, false);
		});

		it("rejects missing jsonrpc field", () => {
			const result = validateMessage({ id: 1, method: "test" });
			assert.strictEqual(result.valid, false);
		});

		it("rejects invalid jsonrpc version", () => {
			const result = validateMessage({ jsonrpc: "1.0", id: 1, method: "test" });
			assert.strictEqual(result.valid, false);
		});
	});

	describe("buildResponse", () => {
		it("builds a correct JSON-RPC response", () => {
			const res = buildResponse(42, { status: "ok" });
			assert.deepStrictEqual(res, { jsonrpc: "2.0", id: 42, result: { status: "ok" } });
		});
	});

	describe("buildErrorResponse", () => {
		it("builds a correct error response", () => {
			const res = buildErrorResponse(1, -32600, "Invalid request");
			assert.deepStrictEqual(res, {
				jsonrpc: "2.0",
				id: 1,
				error: { code: -32600, message: "Invalid request" },
			});
		});

		it("includes data when provided", () => {
			const res = buildErrorResponse(1, -32603, "Internal", { detail: "x" });
			assert.strictEqual(res.error.data.detail, "x");
		});
	});

	describe("buildNotification", () => {
		it("builds a notification without params", () => {
			const n = buildNotification("acp/status");
			assert.deepStrictEqual(n, { jsonrpc: "2.0", method: "acp/status" });
		});

		it("builds a notification with params", () => {
			const n = buildNotification("acp/status", { state: "busy" });
			assert.deepStrictEqual(n, {
				jsonrpc: "2.0",
				method: "acp/status",
				params: { state: "busy" },
			});
		});
	});

	describe("ErrorCodes", () => {
		it("has standard JSON-RPC error codes", () => {
			assert.strictEqual(ErrorCodes.PARSE_ERROR, -32700);
			assert.strictEqual(ErrorCodes.METHOD_NOT_FOUND, -32601);
			assert.strictEqual(ErrorCodes.INTERNAL_ERROR, -32603);
		});

		it("has custom ACP error codes", () => {
			assert.strictEqual(ErrorCodes.TIMEOUT, -32000);
			assert.strictEqual(ErrorCodes.RATE_LIMITED, -32001);
		});
	});
});

describe("ACP Server", () => {
	let input, output, server, responses;

	beforeEach(() => {
		input = new PassThrough();
		output = new PassThrough();
		responses = [];
		output.on("data", (chunk) => {
			responses.push(
				...chunk
					.toString()
					.split("\n")
					.filter(Boolean)
					.map((line) => JSON.parse(line)),
			);
		});

		server = createAcpServer({
			dispatchMessage: async (content) => ({ content: `echo: ${content}`, interrupted: false }),
			listTools: () => [{ name: "test-tool", description: "A test tool" }],
			listSkills: () => [{ name: "test-skill", description: "A test skill" }],
			config: { maxConcurrentRequests: 2, requestTimeoutMs: 5000 },
			input,
			output,
		});
	});

	describe("lifecycle", () => {
		it("rejects requests before initialization", async () => {
			server.start();
			const req = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "acp/session/new" });
			input.write(req + "\n");
			await new Promise((r) => setTimeout(r, 50));

			assert.strictEqual(responses.length, 1);
			assert.strictEqual(responses[0].error.code, ErrorCodes.INVALID_REQUEST);
			assert.ok(responses[0].error.message.includes("not initialized"));
			server.stop();
		});

		it("handles initialize and returns capabilities", async () => {
			server.start();
			const req = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} });
			input.write(req + "\n");
			await new Promise((r) => setTimeout(r, 50));

			assert.strictEqual(responses.length, 1);
			assert.strictEqual(responses[0].result.protocolVersion, "1.0");
			assert.strictEqual(responses[0].result.agentName, "madz");
			assert.strictEqual(responses[0].result.capabilities.streaming, true);
			server.stop();
		});

		it("handles shutdown", async () => {
			server.start();
			// Initialize first
			input.write(
				JSON.stringify({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} }) + "\n",
			);
			await new Promise((r) => setTimeout(r, 50));
			// Shutdown
			input.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "acp/shutdown" }) + "\n");
			await new Promise((r) => setTimeout(r, 50));

			assert.strictEqual(responses.length, 2);
			assert.strictEqual(responses[1].result.status, "shutdown");
			server.stop();
		});
	});

	describe("session management", () => {
		it("creates a new session", async () => {
			server.start();
			input.write(
				JSON.stringify({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} }) + "\n",
			);
			await new Promise((r) => setTimeout(r, 50));
			input.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "acp/session/new" }) + "\n");
			await new Promise((r) => setTimeout(r, 50));

			assert.strictEqual(responses[1].result.status, "active");
			assert.ok(responses[1].result.sessionId.startsWith("acp-"));
			server.stop();
		});
	});

	describe("message dispatch", () => {
		it("dispatches a message and returns the response", async () => {
			server.start();
			input.write(
				JSON.stringify({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} }) + "\n",
			);
			await new Promise((r) => setTimeout(r, 50));
			input.write(
				JSON.stringify({
					jsonrpc: "2.0",
					id: 2,
					method: "acp/session/message",
					params: { sessionId: "s1", content: "hello" },
				}) + "\n",
			);
			await new Promise((r) => setTimeout(r, 50));

			assert.strictEqual(responses[1].result.content, "echo: hello");
			assert.strictEqual(responses[1].result.interrupted, false);
			server.stop();
		});

		it("returns error for message without content", async () => {
			server.start();
			input.write(
				JSON.stringify({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} }) + "\n",
			);
			await new Promise((r) => setTimeout(r, 50));
			input.write(
				JSON.stringify({
					jsonrpc: "2.0",
					id: 2,
					method: "acp/session/message",
					params: { sessionId: "s1" },
				}) + "\n",
			);
			await new Promise((r) => setTimeout(r, 50));

			assert.strictEqual(responses[1].error.code, ErrorCodes.INTERNAL_ERROR);
			assert.ok(responses[1].error.message.includes("Missing 'content'"));
			server.stop();
		});
	});

	describe("tool and skill listing", () => {
		it("lists available tools", async () => {
			server.start();
			input.write(
				JSON.stringify({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} }) + "\n",
			);
			await new Promise((r) => setTimeout(r, 50));
			input.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "acp/tools/list" }) + "\n");
			await new Promise((r) => setTimeout(r, 50));

			assert.strictEqual(responses[1].result.tools.length, 1);
			assert.strictEqual(responses[1].result.tools[0].name, "test-tool");
			server.stop();
		});

		it("lists available skills", async () => {
			server.start();
			input.write(
				JSON.stringify({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} }) + "\n",
			);
			await new Promise((r) => setTimeout(r, 50));
			input.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "acp/skills/list" }) + "\n");
			await new Promise((r) => setTimeout(r, 50));

			assert.strictEqual(responses[1].result.skills.length, 1);
			assert.strictEqual(responses[1].result.skills[0].name, "test-skill");
			server.stop();
		});
	});

	describe("error handling", () => {
		it("returns parse error for invalid JSON", async () => {
			server.start();
			input.write("not json\n");
			await new Promise((r) => setTimeout(r, 50));

			assert.strictEqual(responses.length, 1);
			assert.strictEqual(responses[0].error.code, ErrorCodes.PARSE_ERROR);
			server.stop();
		});

		it("returns method not found for unknown methods", async () => {
			server.start();
			input.write(
				JSON.stringify({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} }) + "\n",
			);
			await new Promise((r) => setTimeout(r, 50));
			input.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "acp/unknown" }) + "\n");
			await new Promise((r) => setTimeout(r, 50));

			assert.strictEqual(responses[1].error.code, ErrorCodes.METHOD_NOT_FOUND);
			server.stop();
		});

		it("ignores empty lines", async () => {
			server.start();
			input.write("\n\n");
			await new Promise((r) => setTimeout(r, 50));

			assert.strictEqual(responses.length, 0);
			server.stop();
		});
	});

	describe("rate limiting", () => {
		it("rejects when max concurrent requests exceeded", async () => {
			// Create a server with maxConcurrentRequests = 1
			const slowServer = createAcpServer({
				dispatchMessage: async () => {
					await new Promise((r) => setTimeout(r, 200));
					return { content: "slow", interrupted: false };
				},
				config: { maxConcurrentRequests: 1, requestTimeoutMs: 5000 },
				input,
				output,
			});

			slowServer.start();
			input.write(
				JSON.stringify({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} }) + "\n",
			);
			await new Promise((r) => setTimeout(r, 50));

			// Send two messages simultaneously
			input.write(
				JSON.stringify({
					jsonrpc: "2.0",
					id: 2,
					method: "acp/session/message",
					params: { sessionId: "s1", content: "first" },
				}) + "\n",
			);
			await new Promise((r) => setTimeout(r, 10));
			input.write(
				JSON.stringify({
					jsonrpc: "2.0",
					id: 3,
					method: "acp/session/message",
					params: { sessionId: "s1", content: "second" },
				}) + "\n",
			);
			await new Promise((r) => setTimeout(r, 50));

			// One should be rate-limited
			const rateLimited = responses.find((r) => r.error?.code === ErrorCodes.RATE_LIMITED);
			assert.ok(rateLimited, "Expected a rate-limited response");
			slowServer.stop();
		});
	});
});
