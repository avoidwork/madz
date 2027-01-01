import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createToolRetryMiddleware } from "../../../../src/agent/middleware/toolRetry.js";

describe("toolRetryMiddleware", () => {
	describe("createToolRetryMiddleware", () => {
		it("returns a middleware with correct name", () => {
			const mw = createToolRetryMiddleware({ maxRetries: 3, tools: ["web-search"] });
			assert.equal(mw.name, "ToolRetry");
		});

		it("retries listed tool on transient error and succeeds", async () => {
			let callCount = 0;
			const mw = createToolRetryMiddleware({
				maxRetries: 3,
				tools: ["web-search"],
				sleep: async () => {},
			});

			const handler = async () => {
				callCount++;
				if (callCount < 3) {
					const err = new Error("Service Unavailable");
					err.status = 503;
					throw err;
				}
				return { result: "success" };
			};

			const request = { tool: { name: "web-search" } };
			const result = await mw.wrapToolCall(request, handler);
			assert.equal(callCount, 3);
			assert.deepEqual(result, { result: "success" });
		});

		it("does not retry unlisted tool", async () => {
			let callCount = 0;
			const mw = createToolRetryMiddleware({
				maxRetries: 3,
				tools: ["web-search"],
				sleep: async () => {},
			});

			const handler = async () => {
				callCount++;
				const err = new Error("Connection reset");
				err.code = "ECONNRESET";
				throw err;
			};

			const request = { tool: { name: "file-read" } };
			await assert.rejects(
				() => mw.wrapToolCall(request, handler),
				(err) => err.code === "ECONNRESET",
			);
			assert.equal(callCount, 1);
		});

		it("does not retry non-transient error on listed tool", async () => {
			let callCount = 0;
			const mw = createToolRetryMiddleware({
				maxRetries: 3,
				tools: ["web-search"],
				sleep: async () => {},
			});

			const handler = async () => {
				callCount++;
				const err = new Error("Bad Request");
				err.status = 400;
				throw err;
			};

			const request = { tool: { name: "web-search" } };
			await assert.rejects(
				() => mw.wrapToolCall(request, handler),
				(err) => err.status === 400,
			);
			assert.equal(callCount, 1);
		});

		it("respects maxRetries limit", async () => {
			let callCount = 0;
			const mw = createToolRetryMiddleware({
				maxRetries: 2,
				tools: ["web-search"],
				sleep: async () => {},
			});

			const handler = async () => {
				callCount++;
				const err = new Error("Server Error");
				err.status = 500;
				throw err;
			};

			const request = { tool: { name: "web-search" } };
			await assert.rejects(
				() => mw.wrapToolCall(request, handler),
				(err) => err.status === 500,
			);
			// 1 initial + 2 retries = 3 total calls
			assert.equal(callCount, 3);
		});

		it("passes through successful calls without retry", async () => {
			let callCount = 0;
			const mw = createToolRetryMiddleware({
				maxRetries: 3,
				tools: ["web-search"],
				sleep: async () => {},
			});

			const handler = async () => {
				callCount++;
				return { result: "ok" };
			};

			const request = { tool: { name: "web-search" } };
			const result = await mw.wrapToolCall(request, handler);
			assert.equal(callCount, 1);
			assert.deepEqual(result, { result: "ok" });
		});

		it("retries on 429 for listed tool", async () => {
			let callCount = 0;
			const mw = createToolRetryMiddleware({
				maxRetries: 2,
				tools: ["api-call"],
				sleep: async () => {},
			});

			const handler = async () => {
				callCount++;
				if (callCount === 1) {
					const err = new Error("Rate Limited");
					err.status = 429;
					throw err;
				}
				return { result: "ok" };
			};

			const request = { tool: { name: "api-call" } };
			const result = await mw.wrapToolCall(request, handler);
			assert.equal(callCount, 2);
			assert.deepEqual(result, { result: "ok" });
		});

		it("handles multiple tools in list", async () => {
			let callCount = 0;
			const mw = createToolRetryMiddleware({
				maxRetries: 1,
				tools: ["tool-a", "tool-b"],
				sleep: async () => {},
			});

			const handler = async () => {
				callCount++;
				if (callCount === 1) {
					const err = new Error("Timeout");
					err.code = "ETIMEDOUT";
					throw err;
				}
				return { result: "ok" };
			};

			const request = { tool: { name: "tool-b" } };
			const result = await mw.wrapToolCall(request, handler);
			assert.equal(callCount, 2);
			assert.deepEqual(result, { result: "ok" });
		});

		it("does not retry when tools array is empty", async () => {
			let callCount = 0;
			const mw = createToolRetryMiddleware({
				maxRetries: 3,
				tools: [],
				sleep: async () => {},
			});

			const handler = async () => {
				callCount++;
				const err = new Error("Server Error");
				err.status = 500;
				throw err;
			};

			const request = { tool: { name: "web-search" } };
			await assert.rejects(
				() => mw.wrapToolCall(request, handler),
				(err) => err.status === 500,
			);
			assert.equal(callCount, 1);
		});
	});
});
