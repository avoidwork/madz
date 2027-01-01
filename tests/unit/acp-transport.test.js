import { describe, it } from "node:test";
import assert from "node:assert";
import { createAcpHandler } from "../../src/acp/server.js";
import { ErrorCodes } from "../../src/acp/protocol.js";

/**
 * Collect messages sent through the handler sink.
 * @returns {{ messages: object[], send: (msg: object) => void }}
 */
function makeSink() {
	const messages = [];
	return { messages, send: (msg) => messages.push(msg) };
}

describe("ACP Transport Abstraction", () => {
	describe("createAcpHandler", () => {
		it("dispatches initialize and returns capabilities", async () => {
			const { messages, send } = makeSink();
			const handler = createAcpHandler({
				dispatchMessage: async () => ({ content: "", interrupted: false }),
				send,
			});

			await handler.processMessage({ jsonrpc: "2.0", id: 1, method: "acp/initialize", params: {} });

			assert.strictEqual(messages.length, 1);
			assert.strictEqual(messages[0].result.agentName, "madz");
			assert.strictEqual(handler.initialized, true);
		});

		it("rejects requests before initialization", async () => {
			const { messages, send } = makeSink();
			const handler = createAcpHandler({
				dispatchMessage: async () => ({ content: "", interrupted: false }),
				send,
			});

			await handler.processMessage({ jsonrpc: "2.0", id: 1, method: "acp/session/new" });

			assert.strictEqual(messages[0].error.code, ErrorCodes.INVALID_REQUEST);
			assert.ok(messages[0].error.message.includes("not initialized"));
		});

		it("rejects invalid messages with INVALID_REQUEST", async () => {
			const { messages, send } = makeSink();
			const handler = createAcpHandler({
				dispatchMessage: async () => ({ content: "", interrupted: false }),
				send,
			});

			await handler.processMessage({ jsonrpc: "1.0", id: 1, method: "acp/initialize" });

			assert.strictEqual(messages[0].error.code, ErrorCodes.INVALID_REQUEST);
		});

		it("suppresses responses for client notifications", async () => {
			const { messages, send } = makeSink();
			const handler = createAcpHandler({
				dispatchMessage: async () => ({ content: "", interrupted: false }),
				send,
			});

			await handler.processMessage({ jsonrpc: "2.0", method: "acp/status", params: {} });

			assert.strictEqual(messages.length, 0);
		});

		it("dispatches messages and streams notifications through the sink", async () => {
			const { messages, send } = makeSink();
			const handler = createAcpHandler({
				dispatchMessage: async (content, callback) => {
					callback({ type: "message", text: "hello " });
					callback({ type: "tool_use", name: "test-tool" });
					callback({ type: "message", text: "world" });
					return { content: "hello world", interrupted: false };
				},
				send,
			});

			await handler.processMessage({ jsonrpc: "2.0", id: 1, method: "acp/initialize" });
			await handler.processMessage({
				jsonrpc: "2.0",
				id: 2,
				method: "acp/session/message",
				params: { sessionId: "s1", content: "hi" },
			});

			const notifications = messages.filter((m) => m.method);
			assert.strictEqual(notifications.length, 3);
			assert.strictEqual(notifications[0].method, "acp/stream/chunk");
			assert.strictEqual(notifications[1].method, "acp/tool/use");
			const response = messages.find((m) => m.id === 2);
			assert.strictEqual(response.result.content, "hello world");
		});

		it("enforces the concurrency limit", async () => {
			const { messages, send } = makeSink();
			const handler = createAcpHandler({
				dispatchMessage: async () => {
					await new Promise((r) => setTimeout(r, 100));
					return { content: "slow", interrupted: false };
				},
				config: { maxConcurrentRequests: 1, requestTimeoutMs: 5000 },
				send,
			});

			await handler.processMessage({ jsonrpc: "2.0", id: 1, method: "acp/initialize" });
			const first = handler.processMessage({
				jsonrpc: "2.0",
				id: 2,
				method: "acp/session/message",
				params: { sessionId: "s1", content: "first" },
			});
			await new Promise((r) => setTimeout(r, 10));
			await handler.processMessage({
				jsonrpc: "2.0",
				id: 3,
				method: "acp/session/message",
				params: { sessionId: "s1", content: "second" },
			});
			await first;

			const rateLimited = messages.find((m) => m.error?.code === ErrorCodes.RATE_LIMITED);
			assert.ok(rateLimited, "Expected a rate-limited response");
		});

		it("enforces the request timeout", async () => {
			const { messages, send } = makeSink();
			const handler = createAcpHandler({
				dispatchMessage: async () => {
					await new Promise((r) => setTimeout(r, 500));
					return { content: "slow", interrupted: false };
				},
				config: { maxConcurrentRequests: 5, requestTimeoutMs: 50 },
				send,
			});

			await handler.processMessage({ jsonrpc: "2.0", id: 1, method: "acp/initialize" });
			await handler.processMessage({
				jsonrpc: "2.0",
				id: 2,
				method: "acp/session/message",
				params: { sessionId: "s1", content: "hi" },
			});

			const timedOut = messages.find((m) => m.error?.code === ErrorCodes.TIMEOUT);
			assert.ok(timedOut, "Expected a timeout response");
		});

		it("returns METHOD_NOT_FOUND for unknown methods", async () => {
			const { messages, send } = makeSink();
			const handler = createAcpHandler({
				dispatchMessage: async () => ({ content: "", interrupted: false }),
				send,
			});

			await handler.processMessage({ jsonrpc: "2.0", id: 1, method: "acp/initialize" });
			await handler.processMessage({ jsonrpc: "2.0", id: 2, method: "acp/unknown" });

			assert.strictEqual(messages[1].error.code, ErrorCodes.METHOD_NOT_FOUND);
		});

		it("notify() is a no-op after shutdown", async () => {
			const { messages, send } = makeSink();
			const handler = createAcpHandler({
				dispatchMessage: async () => ({ content: "", interrupted: false }),
				send,
			});

			await handler.processMessage({ jsonrpc: "2.0", id: 1, method: "acp/initialize" });
			await handler.processMessage({ jsonrpc: "2.0", id: 2, method: "acp/shutdown" });
			handler.notify("acp/status", { state: "busy" });

			assert.strictEqual(handler.shuttingDown, true);
			assert.strictEqual(messages.filter((m) => m.method === "acp/status").length, 0);
		});
	});
});
