/**
 * Unit tests for call-limit middleware registration.
 * Verifies that modelCallLimitMiddleware and toolCallLimitMiddleware
 * produce correct middleware objects with proper option gating.
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { modelCallLimitMiddleware, toolCallLimitMiddleware } from "langchain";
import { CallLimitsSchema } from "../../../src/config/schemas/agent.js";

describe("call-limit middleware registration", () => {
	describe("modelCallLimitMiddleware", () => {
		it("creates middleware with runLimit only", () => {
			const mw = modelCallLimitMiddleware({ runLimit: 50 });
			assert.strictEqual(mw.name, "ModelCallLimitMiddleware");
			assert.ok(mw.beforeModel || mw.wrapModelCall, "has model interception hook");
		});

		it("creates middleware with runLimit and threadLimit", () => {
			const mw = modelCallLimitMiddleware({ runLimit: 50, threadLimit: 200 });
			assert.strictEqual(mw.name, "ModelCallLimitMiddleware");
		});

		it("creates middleware with no options (defaults)", () => {
			const mw = modelCallLimitMiddleware();
			assert.strictEqual(mw.name, "ModelCallLimitMiddleware");
		});
	});

	describe("toolCallLimitMiddleware", () => {
		it("creates middleware with runLimit only", () => {
			const mw = toolCallLimitMiddleware({ runLimit: 100 });
			assert.strictEqual(mw.name, "ToolCallLimitMiddleware");
			assert.ok(mw.afterAgent, "has afterAgent hook");
		});

		it("creates middleware with runLimit and threadLimit", () => {
			const mw = toolCallLimitMiddleware({ runLimit: 100, threadLimit: 500 });
			assert.strictEqual(mw.name, "ToolCallLimitMiddleware");
		});

		it("creates middleware with exitBehavior", () => {
			const mw = toolCallLimitMiddleware({ runLimit: 10, exitBehavior: "error" });
			assert.strictEqual(mw.name, "ToolCallLimitMiddleware");
		});
	});

	describe("checkpointer gating logic", () => {
		it("passes threadLimit when checkpointer present and limit configured", () => {
			const checkpointer = {}; // simulate checkpointer presence
			const callLimits = CallLimitsSchema.parse({
				modelRunLimit: 25,
				modelThreadLimit: 200,
				toolRunLimit: 50,
				toolThreadLimit: 500,
			});

			const modelOpts = {
				runLimit: callLimits.modelRunLimit,
				...(checkpointer && callLimits.modelThreadLimit
					? { threadLimit: callLimits.modelThreadLimit }
					: {}),
			};
			const toolOpts = {
				runLimit: callLimits.toolRunLimit,
				...(checkpointer && callLimits.toolThreadLimit
					? { threadLimit: callLimits.toolThreadLimit }
					: {}),
			};

			assert.strictEqual(modelOpts.runLimit, 25);
			assert.strictEqual(modelOpts.threadLimit, 200);
			assert.strictEqual(toolOpts.runLimit, 50);
			assert.strictEqual(toolOpts.threadLimit, 500);
		});

		it("omits threadLimit when no checkpointer", () => {
			const checkpointer = null;
			const callLimits = CallLimitsSchema.parse({
				modelRunLimit: 25,
				modelThreadLimit: 200,
				toolRunLimit: 50,
				toolThreadLimit: 500,
			});

			const modelOpts = {
				runLimit: callLimits.modelRunLimit,
				...(checkpointer && callLimits.modelThreadLimit
					? { threadLimit: callLimits.modelThreadLimit }
					: {}),
			};
			const toolOpts = {
				runLimit: callLimits.toolRunLimit,
				...(checkpointer && callLimits.toolThreadLimit
					? { threadLimit: callLimits.toolThreadLimit }
					: {}),
			};

			assert.strictEqual(modelOpts.runLimit, 25);
			assert.strictEqual(modelOpts.threadLimit, undefined);
			assert.strictEqual(toolOpts.runLimit, 50);
			assert.strictEqual(toolOpts.threadLimit, undefined);
		});

		it("omits threadLimit when checkpointer present but no thread limit configured", () => {
			const checkpointer = {};
			const callLimits = CallLimitsSchema.parse({
				modelRunLimit: 25,
				toolRunLimit: 50,
			});

			const modelOpts = {
				runLimit: callLimits.modelRunLimit,
				...(checkpointer && callLimits.modelThreadLimit
					? { threadLimit: callLimits.modelThreadLimit }
					: {}),
			};

			assert.strictEqual(modelOpts.runLimit, 25);
			assert.strictEqual(modelOpts.threadLimit, undefined);
		});
	});
});
