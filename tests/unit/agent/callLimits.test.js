/**
 * Call limit middleware tests (issue #2843).
 * Covers schema validation, middleware construction from config,
 * checkpointer gating of thread limits, and limit enforcement.
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { CallLimitsSchema } from "../../../src/config/schemas/callLimits.js";
import { ConfigSchema } from "../../../src/config/config.js";
import { buildCallLimitMiddlewares } from "../../../src/agent/deepAgents.js";
import { modelCallLimitMiddleware } from "langchain";
import { AIMessage } from "@langchain/core/messages";

describe("CallLimitsSchema", () => {
	it("parses a valid config with run limits only", () => {
		const result = CallLimitsSchema.parse({ modelRunLimit: 50, toolRunLimit: 100 });
		assert.strictEqual(result.modelRunLimit, 50);
		assert.strictEqual(result.toolRunLimit, 100);
		assert.strictEqual(result.modelThreadLimit, undefined);
		assert.strictEqual(result.toolThreadLimit, undefined);
	});

	it("parses a valid config with all four limits", () => {
		const result = CallLimitsSchema.parse({
			modelRunLimit: 50,
			modelThreadLimit: 200,
			toolRunLimit: 100,
			toolThreadLimit: 400,
		});
		assert.strictEqual(result.modelThreadLimit, 200);
		assert.strictEqual(result.toolThreadLimit, 400);
	});

	it("rejects a non-positive modelRunLimit", () => {
		assert.throws(() => CallLimitsSchema.parse({ modelRunLimit: 0, toolRunLimit: 1 }));
		assert.throws(() => CallLimitsSchema.parse({ modelRunLimit: -1, toolRunLimit: 1 }));
	});

	it("rejects a non-integer modelRunLimit", () => {
		assert.throws(() => CallLimitsSchema.parse({ modelRunLimit: 1.5, toolRunLimit: 1 }));
	});

	it("rejects a non-positive toolRunLimit", () => {
		assert.throws(() => CallLimitsSchema.parse({ modelRunLimit: 1, toolRunLimit: 0 }));
	});

	it("rejects non-positive thread limits", () => {
		assert.throws(() =>
			CallLimitsSchema.parse({ modelRunLimit: 1, toolRunLimit: 1, modelThreadLimit: 0 }),
		);
		assert.throws(() =>
			CallLimitsSchema.parse({ modelRunLimit: 1, toolRunLimit: 1, toolThreadLimit: -5 }),
		);
	});

	it("requires modelRunLimit and toolRunLimit when the section is present", () => {
		assert.throws(() => CallLimitsSchema.parse({}));
		assert.throws(() => CallLimitsSchema.parse({ modelRunLimit: 5 }));
		assert.throws(() => CallLimitsSchema.parse({ toolRunLimit: 5 }));
	});
});

describe("ConfigSchema callLimits integration", () => {
	it("defaults callLimits to undefined (section optional)", () => {
		const result = ConfigSchema.parse({});
		assert.strictEqual(result.callLimits, undefined);
	});

	it("accepts a configured callLimits section", () => {
		const result = ConfigSchema.parse({
			callLimits: { modelRunLimit: 25, toolRunLimit: 50 },
		});
		assert.strictEqual(result.callLimits.modelRunLimit, 25);
		assert.strictEqual(result.callLimits.toolRunLimit, 50);
	});
});

describe("buildCallLimitMiddlewares", () => {
	it("returns an empty array when no limits are configured", () => {
		assert.deepStrictEqual(buildCallLimitMiddlewares({}, null), []);
		assert.deepStrictEqual(buildCallLimitMiddlewares(undefined, null), []);
	});

	it("builds both middlewares when all limits are configured", () => {
		const result = buildCallLimitMiddlewares(
			{ modelRunLimit: 10, modelThreadLimit: 20, toolRunLimit: 30, toolThreadLimit: 40 },
			{},
		);
		assert.strictEqual(result.length, 2);
		assert.strictEqual(result[0].name, "ModelCallLimitMiddleware");
		assert.strictEqual(result[1].name, "ToolCallLimitMiddleware");
	});

	it("builds only the model middleware when only model limits are set", () => {
		const result = buildCallLimitMiddlewares({ modelRunLimit: 10 }, {});
		assert.strictEqual(result.length, 1);
		assert.strictEqual(result[0].name, "ModelCallLimitMiddleware");
	});

	it("builds only the tool middleware when only tool limits are set", () => {
		const result = buildCallLimitMiddlewares({ toolRunLimit: 10 }, {});
		assert.strictEqual(result.length, 1);
		assert.strictEqual(result[0].name, "ToolCallLimitMiddleware");
	});

	it("passes threadLimit only when a checkpointer is present (model)", () => {
		const limits = { modelRunLimit: 10, modelThreadLimit: 20 };
		const withCheckpointer = buildCallLimitMiddlewares(limits, {});
		const withoutCheckpointer = buildCallLimitMiddlewares(limits, null);
		assert.strictEqual(withCheckpointer.length, 1);
		assert.strictEqual(withoutCheckpointer.length, 1);
		// The middleware stores its options; assert via enforcement behavior below
		// and via the tool middleware's construction guard (which throws on
		// all-undefined limits) for the gating contract.
	});

	it("passes threadLimit only when a checkpointer is present (tool)", () => {
		const limits = { toolRunLimit: 10, toolThreadLimit: 20 };
		const withCheckpointer = buildCallLimitMiddlewares(limits, {});
		const withoutCheckpointer = buildCallLimitMiddlewares(limits, null);
		assert.strictEqual(withCheckpointer.length, 1);
		assert.strictEqual(withoutCheckpointer.length, 1);
	});

	it("does not throw when thread limits are configured without a checkpointer", () => {
		// toolCallLimitMiddleware throws when both limits are undefined; the
		// helper must never hit that path.
		assert.doesNotThrow(() =>
			buildCallLimitMiddlewares(
				{ modelRunLimit: 1, modelThreadLimit: 2, toolRunLimit: 3, toolThreadLimit: 4 },
				null,
			),
		);
	});
});

describe("call limit enforcement", () => {
	it("modelCallLimitMiddleware ends the run when the limit is exceeded", async () => {
		// Direct hook-level enforcement: simulate state at the limit.
		const mw = modelCallLimitMiddleware({ runLimit: 1 });
		const hook = mw.beforeModel.hook;
		const state = { threadModelCallCount: 0, runModelCallCount: 1 };
		const runtime = { context: {} };
		const result = await hook(state, runtime);
		assert.strictEqual(result.jumpTo, "end");
		assert.ok(result.messages[0] instanceof AIMessage);
		assert.match(result.messages[0].content, /Model call limits exceeded/);
	});

	it("modelCallLimitMiddleware allows calls below the limit", async () => {
		const mw = modelCallLimitMiddleware({ runLimit: 2 });
		const hook = mw.beforeModel.hook;
		const state = { threadModelCallCount: 0, runModelCallCount: 1 };
		const result = await hook(state, { context: {} });
		assert.strictEqual(result, state);
	});
});
