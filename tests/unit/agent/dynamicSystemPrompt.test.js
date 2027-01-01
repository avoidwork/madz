/**
 * Tests for createDynamicSystemPromptMiddleware.
 *
 * Verifies: prompt rebuilding on input change, caching when inputs unchanged,
 * validation (empty string, non-string), and error propagation.
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { createDynamicSystemPromptMiddleware } from "../../../src/agent/middleware/dynamicSystemPrompt.js";

/**
 * Build a fake model request with a systemMessage that captures concat calls.
 * @param {object} state - The agent state
 * @param {object} [runtime] - The runtime context
 * @returns {{ request: object, captured: string[] }}
 */
function makeRequest(state = {}, runtime = {}) {
	const captured = [];
	const request = {
		state,
		runtime,
		systemMessage: {
			concat: (text) => {
				captured.push(text);
				return { content: text };
			},
		},
	};
	return { request, captured };
}

describe("createDynamicSystemPromptMiddleware", () => {
	it("has the correct middleware name", () => {
		const mw = createDynamicSystemPromptMiddleware({
			build: () => "test prompt",
			inputs: [],
		});
		assert.strictEqual(mw.name, "DynamicSystemPromptMiddleware");
	});

	it("throws if build is not a function", () => {
		assert.throws(
			() => createDynamicSystemPromptMiddleware({ build: "not a function" }),
			/must be a function/,
		);
	});

	it("rebuilds the prompt when a declared input changes", async () => {
		let callCount = 0;
		const mw = createDynamicSystemPromptMiddleware({
			build: (state) => {
				callCount++;
				return `Project: ${state.project}`;
			},
			inputs: ["project"],
		});

		// First call with project=alpha
		const { request: req1, captured: cap1 } = makeRequest({ project: "alpha" });
		await mw.wrapModelCall(req1, (r) => r);
		assert.strictEqual(callCount, 1);
		assert.strictEqual(cap1[0], "Project: alpha");

		// Second call with project=beta (input changed)
		const { request: req2, captured: cap2 } = makeRequest({ project: "beta" });
		await mw.wrapModelCall(req2, (r) => r);
		assert.strictEqual(callCount, 2);
		assert.strictEqual(cap2[0], "Project: beta");
	});

	it("caches the prompt when declared inputs are unchanged", async () => {
		let callCount = 0;
		const mw = createDynamicSystemPromptMiddleware({
			build: (state) => {
				callCount++;
				return `Project: ${state.project}`;
			},
			inputs: ["project"],
		});

		// First call
		const { request: req1 } = makeRequest({ project: "alpha" });
		await mw.wrapModelCall(req1, (r) => r);
		assert.strictEqual(callCount, 1);

		// Second call with same input (should use cache)
		const { request: req2, captured: cap2 } = makeRequest({ project: "alpha" });
		await mw.wrapModelCall(req2, (r) => r);
		assert.strictEqual(callCount, 1); // builder not called again
		assert.strictEqual(cap2[0], "Project: alpha");
	});

	it("rejects an empty string return from the builder", async () => {
		const mw = createDynamicSystemPromptMiddleware({
			build: () => "",
			inputs: [],
		});

		const { request } = makeRequest({});
		await assert.rejects(
			() => mw.wrapModelCall(request, (r) => r),
			/must not return an empty string/,
		);
	});

	it("rejects a whitespace-only string return from the builder", async () => {
		const mw = createDynamicSystemPromptMiddleware({
			build: () => "   ",
			inputs: [],
		});

		const { request } = makeRequest({});
		await assert.rejects(
			() => mw.wrapModelCall(request, (r) => r),
			/must not return an empty string/,
		);
	});

	it("rejects a non-string return from the builder", async () => {
		const mw = createDynamicSystemPromptMiddleware({
			build: () => 42,
			inputs: [],
		});

		const { request } = makeRequest({});
		await assert.rejects(() => mw.wrapModelCall(request, (r) => r), /must return a string/);
	});

	it("propagates builder exceptions without caching", async () => {
		let shouldThrow = true;
		const mw = createDynamicSystemPromptMiddleware({
			build: (state) => {
				if (shouldThrow) throw new Error("build failed");
				return `Project: ${state.project}`;
			},
			inputs: ["project"],
		});

		// First call throws
		const { request: req1 } = makeRequest({ project: "alpha" });
		await assert.rejects(() => mw.wrapModelCall(req1, (r) => r), /build failed/);

		// Second call succeeds (cache was not poisoned)
		shouldThrow = false;
		const { request: req2, captured: cap2 } = makeRequest({ project: "alpha" });
		await mw.wrapModelCall(req2, (r) => r);
		assert.strictEqual(cap2[0], "Project: alpha");
	});

	it("does not share cache across instances", async () => {
		let count1 = 0;
		let count2 = 0;
		const mw1 = createDynamicSystemPromptMiddleware({
			build: () => {
				count1++;
				return "prompt1";
			},
			inputs: [],
		});
		const mw2 = createDynamicSystemPromptMiddleware({
			build: () => {
				count2++;
				return "prompt2";
			},
			inputs: [],
		});

		const { request: req1 } = makeRequest({});
		await mw1.wrapModelCall(req1, (r) => r);
		await mw2.wrapModelCall(req1, (r) => r);

		assert.strictEqual(count1, 1);
		assert.strictEqual(count2, 1);
	});

	it("passes the handler the request with the rebuilt system message", async () => {
		const mw = createDynamicSystemPromptMiddleware({
			build: () => "dynamic prompt",
			inputs: [],
		});

		let handlerReceived = null;
		const { request } = makeRequest({});
		await mw.wrapModelCall(request, (r) => {
			handlerReceived = r;
			return { ok: true };
		});

		assert.ok(handlerReceived);
		assert.ok(handlerReceived.systemMessage);
	});
});
