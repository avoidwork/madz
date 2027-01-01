import { describe, it } from "node:test";
import assert from "node:assert";
import { buildResilienceMiddlewares } from "../../../src/agent/deepAgents.js";

/** Minimal wrapModelCall request shape. */
function makeRequest() {
	return { messages: [], systemMessage: null, model: {} };
}

/** Minimal wrapToolCall request shape. */
function makeToolRequest(name, id = "call_1") {
	return { tool: { name }, toolCall: { id, name } };
}

/** Build an error carrying an HTTP status. */
function httpError(status, message = "provider failure") {
	const err = new Error(message);
	err.status = status;
	return err;
}

/** Build a network-level error carrying a code. */
function networkError(code, message = "socket failure") {
	const err = new Error(message);
	err.code = code;
	return err;
}

describe("buildResilienceMiddlewares", () => {
	it("returns an empty array when unconfigured (no-op defaults)", () => {
		assert.deepStrictEqual(buildResilienceMiddlewares(undefined), []);
		assert.deepStrictEqual(
			buildResilienceMiddlewares({
				modelRetry: { maxRetries: 0, backoffFactor: 2, initialDelayMs: 1000 },
				toolRetry: { maxRetries: 0, tools: [] },
			}),
			[],
		);
	});

	it("registers only the model retry middleware when only modelRetry is configured", () => {
		const mws = buildResilienceMiddlewares({
			modelRetry: { maxRetries: 2, backoffFactor: 2, initialDelayMs: 0 },
		});
		assert.strictEqual(mws.length, 1);
		assert.strictEqual(mws[0].name, "modelRetryMiddleware");
	});

	it("registers only the tool retry middleware when only toolRetry is configured", () => {
		const mws = buildResilienceMiddlewares({
			toolRetry: { maxRetries: 1, tools: ["web.search"] },
		});
		assert.strictEqual(mws.length, 1);
		assert.strictEqual(mws[0].name, "toolRetryMiddleware");
	});

	it("registers nothing for toolRetry with an empty tools allowlist", () => {
		// An empty langchain tool filter would retry ALL tools — the builder
		// must not construct the middleware in that case.
		const mws = buildResilienceMiddlewares({
			toolRetry: { maxRetries: 2, tools: [] },
		});
		assert.deepStrictEqual(mws, []);
	});

	it("registers both middlewares when both sections are configured", () => {
		const mws = buildResilienceMiddlewares({
			modelRetry: { maxRetries: 2, backoffFactor: 2, initialDelayMs: 0 },
			toolRetry: { maxRetries: 1, tools: ["web.search"] },
		});
		assert.deepStrictEqual(
			mws.map((mw) => mw.name),
			["modelRetryMiddleware", "toolRetryMiddleware"],
		);
	});
});

describe("model retry middleware behavior", () => {
	/** Build the model retry middleware with zero delays (no real waiting). */
	function buildModelRetry(maxRetries = 2) {
		const [mw] = buildResilienceMiddlewares({
			modelRetry: { maxRetries, backoffFactor: 2, initialDelayMs: 0 },
		});
		return mw;
	}

	it("retries a 5xx error and succeeds on a later attempt", async () => {
		const mw = buildModelRetry(2);
		let calls = 0;
		const result = await mw.wrapModelCall(makeRequest(), async () => {
			calls += 1;
			if (calls < 3) throw httpError(503);
			return "ok";
		});
		assert.strictEqual(result, "ok");
		assert.strictEqual(calls, 3);
	});

	it("retries a 429 rate-limit error", async () => {
		const mw = buildModelRetry(2);
		let calls = 0;
		const result = await mw.wrapModelCall(makeRequest(), async () => {
			calls += 1;
			if (calls < 2) throw httpError(429);
			return "ok";
		});
		assert.strictEqual(result, "ok");
		assert.strictEqual(calls, 2);
	});

	it("retries a timeout error (ETIMEDOUT)", async () => {
		const mw = buildModelRetry(2);
		let calls = 0;
		const result = await mw.wrapModelCall(makeRequest(), async () => {
			calls += 1;
			if (calls < 2) throw networkError("ETIMEDOUT");
			return "ok";
		});
		assert.strictEqual(result, "ok");
		assert.strictEqual(calls, 2);
	});

	it("retries a connection-reset error (ECONNRESET)", async () => {
		const mw = buildModelRetry(2);
		let calls = 0;
		const result = await mw.wrapModelCall(makeRequest(), async () => {
			calls += 1;
			if (calls < 2) throw networkError("ECONNRESET");
			return "ok";
		});
		assert.strictEqual(result, "ok");
		assert.strictEqual(calls, 2);
	});

	it("does not retry 4xx client errors (400, 401, 403, 404)", async () => {
		const mw = buildModelRetry(2);
		for (const status of [400, 401, 403, 404]) {
			let calls = 0;
			await assert.rejects(
				mw.wrapModelCall(makeRequest(), async () => {
					calls += 1;
					throw httpError(status);
				}),
				/provider failure/,
			);
			assert.strictEqual(calls, 1, `status ${status} must not be retried`);
		}
	});

	it("does not retry abort errors", async () => {
		const mw = buildModelRetry(2);
		let calls = 0;
		const abortErr = new Error("Aborted");
		abortErr.name = "AbortError";
		await assert.rejects(
			mw.wrapModelCall(makeRequest(), async () => {
				calls += 1;
				throw abortErr;
			}),
			/Aborted/,
		);
		assert.strictEqual(calls, 1);
	});

	it("propagates the error after exhausting all retries", async () => {
		const mw = buildModelRetry(2);
		let calls = 0;
		await assert.rejects(
			mw.wrapModelCall(makeRequest(), async () => {
				calls += 1;
				throw httpError(500);
			}),
			/provider failure/,
		);
		// 1 initial attempt + 2 retries
		assert.strictEqual(calls, 3);
	});

	it("returns the result without retrying on success", async () => {
		const mw = buildModelRetry(2);
		let calls = 0;
		const result = await mw.wrapModelCall(makeRequest(), async () => {
			calls += 1;
			return "ok";
		});
		assert.strictEqual(result, "ok");
		assert.strictEqual(calls, 1);
	});
});

describe("tool retry middleware behavior", () => {
	/** Build the tool retry middleware with zero delays (no real waiting). */
	function buildToolRetry(tools, maxRetries = 1) {
		const [mw] = buildResilienceMiddlewares({
			toolRetry: { maxRetries, tools },
		});
		return mw;
	}

	it("retries a configured tool on a transient error and succeeds", async () => {
		const mw = buildToolRetry(["web.search"]);
		let calls = 0;
		const result = await mw.wrapToolCall(makeToolRequest("web.search"), async () => {
			calls += 1;
			if (calls < 2) throw networkError("ETIMEDOUT");
			return "results";
		});
		assert.strictEqual(result, "results");
		assert.strictEqual(calls, 2);
	});

	it("does not retry a tool outside the allowlist", async () => {
		const mw = buildToolRetry(["web.search"]);
		let calls = 0;
		await assert.rejects(
			mw.wrapToolCall(makeToolRequest("execute"), async () => {
				calls += 1;
				throw networkError("ETIMEDOUT");
			}),
			/socket failure/,
		);
		assert.strictEqual(calls, 1);
	});

	it("does not retry a configured tool on a non-transient error", async () => {
		const mw = buildToolRetry(["web.search"]);
		let calls = 0;
		await assert.rejects(
			mw.wrapToolCall(makeToolRequest("web.search"), async () => {
				calls += 1;
				throw httpError(400);
			}),
			/provider failure/,
		);
		assert.strictEqual(calls, 1);
	});

	it("propagates the error after exhausting all retries", async () => {
		const mw = buildToolRetry(["web.search"], 2);
		let calls = 0;
		await assert.rejects(
			mw.wrapToolCall(makeToolRequest("web.search"), async () => {
				calls += 1;
				throw httpError(503);
			}),
			/provider failure/,
		);
		// 1 initial attempt + 2 retries
		assert.strictEqual(calls, 3);
	});

	it("returns the result without retrying on success", async () => {
		const mw = buildToolRetry(["web.search"]);
		let calls = 0;
		const result = await mw.wrapToolCall(makeToolRequest("web.search"), async () => {
			calls += 1;
			return "results";
		});
		assert.strictEqual(result, "results");
		assert.strictEqual(calls, 1);
	});
});
