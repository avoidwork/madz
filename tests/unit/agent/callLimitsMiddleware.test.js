import { describe, it } from "node:test";
import assert from "node:assert";

/**
 * Unit tests for the call-limit middleware registration logic.
 *
 * These tests verify the conditional registration logic extracted from
 * deepAgents.js without requiring the full orchestrator to start. They
 * replicate the same logic that lives in createDeepAgentsOrchestrator().
 */

/**
 * Replicate the middleware registration logic for testing.
 * @param {Object} callLimits - The callLimits config section
 * @param {boolean} hasCheckpointer - Whether a checkpointer is present
 * @returns {{ modelCallLimit: Object|null, toolCallLimit: Object|null }}
 */
function computeCallLimitMiddleware(callLimits, hasCheckpointer) {
	const modelLimitOpts = {};
	if (typeof callLimits.modelRunLimit === "number") {
		modelLimitOpts.runLimit = callLimits.modelRunLimit;
	}
	if (hasCheckpointer && typeof callLimits.modelThreadLimit === "number") {
		modelLimitOpts.threadLimit = callLimits.modelThreadLimit;
	}
	const modelCallLimit = Object.keys(modelLimitOpts).length > 0 ? modelLimitOpts : null;

	const toolLimitOpts = {};
	if (typeof callLimits.toolRunLimit === "number") {
		toolLimitOpts.runLimit = callLimits.toolRunLimit;
	}
	if (hasCheckpointer && typeof callLimits.toolThreadLimit === "number") {
		toolLimitOpts.threadLimit = callLimits.toolThreadLimit;
	}
	const toolCallLimit = Object.keys(toolLimitOpts).length > 0 ? toolLimitOpts : null;

	return { modelCallLimit, toolCallLimit };
}

describe("callLimitsMiddleware registration logic", () => {
	it("returns null for both when callLimits is empty", () => {
		const result = computeCallLimitMiddleware({}, false);
		assert.strictEqual(result.modelCallLimit, null);
		assert.strictEqual(result.toolCallLimit, null);
	});

	it("returns null for both when callLimits has no numeric fields", () => {
		const result = computeCallLimitMiddleware(
			{ modelRunLimit: undefined, toolRunLimit: undefined },
			false,
		);
		assert.strictEqual(result.modelCallLimit, null);
		assert.strictEqual(result.toolCallLimit, null);
	});

	it("computes modelLimitOpts when modelRunLimit is set", () => {
		const result = computeCallLimitMiddleware({ modelRunLimit: 50 }, false);
		assert.deepStrictEqual(result.modelCallLimit, { runLimit: 50 });
		assert.strictEqual(result.toolCallLimit, null);
	});

	it("computes toolLimitOpts when toolRunLimit is set", () => {
		const result = computeCallLimitMiddleware({ toolRunLimit: 100 }, false);
		assert.strictEqual(result.modelCallLimit, null);
		assert.deepStrictEqual(result.toolCallLimit, { runLimit: 100 });
	});

	it("passes threadLimit when checkpointer is present", () => {
		const result = computeCallLimitMiddleware({ modelThreadLimit: 200 }, true);
		assert.deepStrictEqual(result.modelCallLimit, { threadLimit: 200 });
	});

	it("does NOT pass threadLimit when no checkpointer", () => {
		const result = computeCallLimitMiddleware({ modelThreadLimit: 200 }, false);
		// threadLimit alone without checkpointer means no middleware
		assert.strictEqual(result.modelCallLimit, null);
	});

	it("passes both runLimit and threadLimit when both set with checkpointer", () => {
		const result = computeCallLimitMiddleware({ modelRunLimit: 50, modelThreadLimit: 200 }, true);
		assert.deepStrictEqual(result.modelCallLimit, {
			runLimit: 50,
			threadLimit: 200,
		});
	});

	it("passes only runLimit when threadLimit set but no checkpointer", () => {
		const result = computeCallLimitMiddleware({ modelRunLimit: 50, modelThreadLimit: 200 }, false);
		assert.deepStrictEqual(result.modelCallLimit, { runLimit: 50 });
	});

	it("computes both middleware when all limits set with checkpointer", () => {
		const result = computeCallLimitMiddleware(
			{
				modelRunLimit: 50,
				modelThreadLimit: 200,
				toolRunLimit: 100,
				toolThreadLimit: 500,
			},
			true,
		);
		assert.deepStrictEqual(result.modelCallLimit, {
			runLimit: 50,
			threadLimit: 200,
		});
		assert.deepStrictEqual(result.toolCallLimit, {
			runLimit: 100,
			threadLimit: 500,
		});
	});

	it("ignores non-number values", () => {
		const result = computeCallLimitMiddleware({ modelRunLimit: "50", toolRunLimit: null }, true);
		assert.strictEqual(result.modelCallLimit, null);
		assert.strictEqual(result.toolCallLimit, null);
	});
});
