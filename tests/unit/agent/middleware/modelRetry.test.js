import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createModelRetryMiddleware } from "../../../../src/agent/middleware/modelRetry.js";

describe("modelRetryMiddleware", () => {
	describe("createModelRetryMiddleware", () => {
		it("returns a middleware with correct name", () => {
			const mw = createModelRetryMiddleware({ maxRetries: 3 });
			assert.equal(mw.name, "ModelRetry");
		});

		it("retries on transient error and succeeds", async () => {
			let callCount = 0;
			const mw = createModelRetryMiddleware({
				maxRetries: 3,
				backoffFactor: 1,
				initialDelayMs: 1,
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

			const result = await mw.wrapModelCall({}, handler);
			assert.equal(callCount, 3);
			assert.deepEqual(result, { result: "success" });
		});

		it("does not retry on non-transient error", async () => {
			let callCount = 0;
			const mw = createModelRetryMiddleware({
				maxRetries: 3,
				backoffFactor: 2,
				initialDelayMs: 1,
				sleep: async () => {},
			});

			const handler = async () => {
				callCount++;
				const err = new Error("Unauthorized");
				err.status = 401;
				throw err;
			};

			await assert.rejects(
				() => mw.wrapModelCall({}, handler),
				(err) => err.status === 401,
			);
			assert.equal(callCount, 1);
		});

		it("respects maxRetries limit", async () => {
			let callCount = 0;
			const mw = createModelRetryMiddleware({
				maxRetries: 2,
				backoffFactor: 1,
				initialDelayMs: 1,
				sleep: async () => {},
			});

			const handler = async () => {
				callCount++;
				const err = new Error("Server Error");
				err.status = 500;
				throw err;
			};

			await assert.rejects(
				() => mw.wrapModelCall({}, handler),
				(err) => err.status === 500,
			);
			// 1 initial + 2 retries = 3 total calls
			assert.equal(callCount, 3);
		});

		it("does not retry when maxRetries is 0", async () => {
			let callCount = 0;
			const mw = createModelRetryMiddleware({
				maxRetries: 0,
				backoffFactor: 2,
				initialDelayMs: 1000,
				sleep: async () => {},
			});

			const handler = async () => {
				callCount++;
				const err = new Error("Rate Limited");
				err.status = 429;
				throw err;
			};

			await assert.rejects(
				() => mw.wrapModelCall({}, handler),
				(err) => err.status === 429,
			);
			assert.equal(callCount, 1);
		});

		it("passes through successful calls without retry", async () => {
			let callCount = 0;
			const mw = createModelRetryMiddleware({
				maxRetries: 3,
				backoffFactor: 2,
				initialDelayMs: 1000,
				sleep: async () => {},
			});

			const handler = async () => {
				callCount++;
				return { result: "ok" };
			};

			const result = await mw.wrapModelCall({}, handler);
			assert.equal(callCount, 1);
			assert.deepEqual(result, { result: "ok" });
		});

		it("retries on ECONNRESET", async () => {
			let callCount = 0;
			const mw = createModelRetryMiddleware({
				maxRetries: 2,
				backoffFactor: 1,
				initialDelayMs: 1,
				sleep: async () => {},
			});

			const handler = async () => {
				callCount++;
				if (callCount === 1) {
					const err = new Error("Connection reset");
					err.code = "ECONNRESET";
					throw err;
				}
				return { result: "recovered" };
			};

			const result = await mw.wrapModelCall({}, handler);
			assert.equal(callCount, 2);
			assert.deepEqual(result, { result: "recovered" });
		});

		it("retries on ETIMEDOUT", async () => {
			let callCount = 0;
			const mw = createModelRetryMiddleware({
				maxRetries: 2,
				backoffFactor: 1,
				initialDelayMs: 1,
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

			const result = await mw.wrapModelCall({}, handler);
			assert.equal(callCount, 2);
			assert.deepEqual(result, { result: "ok" });
		});

		it("does not retry 400 Bad Request", async () => {
			let callCount = 0;
			const mw = createModelRetryMiddleware({
				maxRetries: 3,
				backoffFactor: 2,
				initialDelayMs: 1,
				sleep: async () => {},
			});

			const handler = async () => {
				callCount++;
				const err = new Error("Bad Request");
				err.status = 400;
				throw err;
			};

			await assert.rejects(
				() => mw.wrapModelCall({}, handler),
				(err) => err.status === 400,
			);
			assert.equal(callCount, 1);
		});
	});
});
