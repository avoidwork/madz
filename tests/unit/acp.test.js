/**
 * Tests for the ACP JSON-RPC protocol layer.
 *
 * Exercises `createAcpHandler` directly — the transport-agnostic pipeline that
 * every transport shares. There is no stdio transport: ACP is exposed only as
 * the `POST /acp` route family on the consolidated woodland web server, so the
 * handler is driven here with an injected sink rather than over a stream.
 *
 * @see {@link src/acp/index.js}
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { createAcpHandler } from "../../src/acp/index.js";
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

	describe("buildResponse / buildErrorResponse / buildNotification", () => {
		it("builds a response envelope", () => {
			const res = buildResponse(1, { ok: true });
			assert.strictEqual(res.jsonrpc, "2.0");
			assert.strictEqual(res.id, 1);
			assert.deepStrictEqual(res.result, { ok: true });
		});

		it("builds an error envelope", () => {
			const res = buildErrorResponse(1, ErrorCodes.INTERNAL_ERROR, "boom");
			assert.strictEqual(res.error.code, ErrorCodes.INTERNAL_ERROR);
			assert.strictEqual(res.error.message, "boom");
		});

		it("builds a notification (no id)", () => {
			const note = buildNotification("acp/stream/chunk", { text: "hi" });
			assert.strictEqual(note.id, undefined);
			assert.strictEqual(note.method, "acp/stream/chunk");
		});

		it("has custom ACP error codes", () => {
			assert.strictEqual(ErrorCodes.TIMEOUT, -32000);
			assert.strictEqual(ErrorCodes.RATE_LIMITED, -32001);
		});
	});
});

/**
 * Build a handler plus a sink that collects every emitted message.
 * @param {Object} [options] - Handler options overrides.
 * @returns {{ handler: Object, sent: Object[] }}
 */
function makeHandler(options = {}) {
	const sent = [];
	const handler = createAcpHandler({
		dispatchMessage: async (content) => ({ content: `echo: ${content}`, interrupted: false }),
		listTools: () => [{ name: "test-tool", description: "A test tool" }],
		listSkills: () => [{ name: "test-skill", description: "A test skill" }],
		config: { maxConcurrentRequests: 2, requestTimeoutMs: 5000 },
		send: (msg) => sent.push(msg),
		...options,
	});
	return { handler, sent };
}

describe("ACP handler", () => {
	describe("lifecycle", () => {
		it("rejects requests before initialization", async () => {
			const { handler, sent } = makeHandler();
			await handler.processMessage({ jsonrpc: "2.0", id: 1, method: "acp/session/new" });

			assert.strictEqual(sent.length, 1);
			assert.strictEqual(sent[0].error.code, ErrorCodes.INVALID_REQUEST);
			assert.ok(sent[0].error.message.includes("not initialized"));
		});

		it("handles initialize and returns capabilities", async () => {
			const { handler, sent } = makeHandler();
			await handler.processMessage({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} });

			assert.strictEqual(sent.length, 1);
			assert.strictEqual(sent[0].result.protocolVersion, "1.0");
			assert.strictEqual(sent[0].result.agentName, "madz");
			assert.strictEqual(sent[0].result.capabilities.streaming, true);
		});

		it("handles shutdown", async () => {
			const { handler, sent } = makeHandler();
			await handler.processMessage({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} });
			await handler.processMessage({ jsonrpc: "2.0", id: 2, method: "acp/shutdown" });

			assert.strictEqual(sent.length, 2);
			assert.strictEqual(sent[1].result.status, "shutdown");
		});
	});

	describe("session management", () => {
		it("creates a new session", async () => {
			const { handler, sent } = makeHandler();
			await handler.processMessage({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} });
			await handler.processMessage({ jsonrpc: "2.0", id: 2, method: "acp/session/new" });

			assert.strictEqual(sent[1].result.status, "active");
			assert.ok(sent[1].result.sessionId.startsWith("acp-"));
		});
	});

	describe("message dispatch", () => {
		it("dispatches a message and returns the response", async () => {
			const { handler, sent } = makeHandler();
			await handler.processMessage({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} });
			await handler.processMessage({
				jsonrpc: "2.0",
				id: 2,
				method: "acp/session/message",
				params: { sessionId: "s1", content: "hello" },
			});

			assert.strictEqual(sent[1].result.content, "echo: hello");
			assert.strictEqual(sent[1].result.interrupted, false);
		});

		it("returns error for message without content", async () => {
			const { handler, sent } = makeHandler();
			await handler.processMessage({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} });
			await handler.processMessage({
				jsonrpc: "2.0",
				id: 2,
				method: "acp/session/message",
				params: { sessionId: "s1" },
			});

			assert.strictEqual(sent[1].error.code, ErrorCodes.INTERNAL_ERROR);
			assert.ok(sent[1].error.message.includes("Missing 'content'"));
		});
	});

	describe("tool and skill listing", () => {
		it("lists available tools", async () => {
			const { handler, sent } = makeHandler();
			await handler.processMessage({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} });
			await handler.processMessage({ jsonrpc: "2.0", id: 2, method: "acp/tools/list" });

			assert.strictEqual(sent[1].result.tools.length, 1);
			assert.strictEqual(sent[1].result.tools[0].name, "test-tool");
		});

		it("lists available skills", async () => {
			const { handler, sent } = makeHandler();
			await handler.processMessage({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} });
			await handler.processMessage({ jsonrpc: "2.0", id: 2, method: "acp/skills/list" });

			assert.strictEqual(sent[1].result.skills.length, 1);
			assert.strictEqual(sent[1].result.skills[0].name, "test-skill");
		});
	});

	describe("error handling", () => {
		it("returns invalid request for a non-object message", async () => {
			const { handler, sent } = makeHandler();
			await handler.processMessage("not json");

			assert.strictEqual(sent.length, 1);
			assert.strictEqual(sent[0].error.code, ErrorCodes.INVALID_REQUEST);
		});

		it("returns method not found for unknown methods", async () => {
			const { handler, sent } = makeHandler();
			await handler.processMessage({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} });
			await handler.processMessage({ jsonrpc: "2.0", id: 2, method: "acp/unknown" });

			assert.strictEqual(sent[1].error.code, ErrorCodes.METHOD_NOT_FOUND);
		});

		it("ignores client notifications (no response)", async () => {
			const { handler, sent } = makeHandler();
			await handler.processMessage({ jsonrpc: "2.0", method: "acp/stream/chunk", params: {} });

			assert.strictEqual(sent.length, 0);
		});
	});

	describe("rate limiting", () => {
		it("rejects when max concurrent requests exceeded", async () => {
			const { handler, sent } = makeHandler({
				dispatchMessage: async () => {
					await new Promise((r) => setTimeout(r, 50));
					return { content: "slow", interrupted: false };
				},
				config: { maxConcurrentRequests: 1, requestTimeoutMs: 5000 },
			});

			await handler.processMessage({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} });

			// Two messages in flight at once against a limit of 1.
			const first = handler.processMessage({
				jsonrpc: "2.0",
				id: 2,
				method: "acp/session/message",
				params: { sessionId: "s1", content: "first" },
			});
			await new Promise((r) => setTimeout(r, 10));
			const second = handler.processMessage({
				jsonrpc: "2.0",
				id: 3,
				method: "acp/session/message",
				params: { sessionId: "s1", content: "second" },
			});
			await Promise.all([first, second]);

			const rateLimited = sent.find((r) => r.error?.code === ErrorCodes.RATE_LIMITED);
			assert.ok(rateLimited, "Expected a rate-limited response");
		});
	});
});
