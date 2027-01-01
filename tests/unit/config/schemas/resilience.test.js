import { describe, it } from "node:test";
import assert from "node:assert";
import {
	ResilienceSchema,
	ModelRetrySchema,
	ToolRetrySchema,
} from "../../../../src/config/schemas/resilience.js";
import { AgentSchema } from "../../../../src/config/schemas/agent.js";
import { ConfigSchema } from "../../../../src/config/config.js";

describe("ModelRetrySchema", () => {
	it("defaults to no-op values (retry disabled)", () => {
		const result = ModelRetrySchema.parse({});
		assert.deepStrictEqual(result, { maxRetries: 0, backoffFactor: 2, initialDelayMs: 1000 });
	});

	it("preserves configured values", () => {
		const result = ModelRetrySchema.parse({
			maxRetries: 3,
			backoffFactor: 1.5,
			initialDelayMs: 500,
		});
		assert.deepStrictEqual(result, { maxRetries: 3, backoffFactor: 1.5, initialDelayMs: 500 });
	});

	it("rejects a negative maxRetries", () => {
		assert.throws(() => ModelRetrySchema.parse({ maxRetries: -1 }));
	});

	it("rejects a non-integer maxRetries", () => {
		assert.throws(() => ModelRetrySchema.parse({ maxRetries: 1.5 }));
	});

	it("rejects a backoffFactor below 1", () => {
		assert.throws(() => ModelRetrySchema.parse({ backoffFactor: 0.5 }));
	});

	it("rejects a negative initialDelayMs", () => {
		assert.throws(() => ModelRetrySchema.parse({ initialDelayMs: -100 }));
	});
});

describe("ToolRetrySchema", () => {
	it("defaults to no-op values (retry disabled, empty allowlist)", () => {
		const result = ToolRetrySchema.parse({});
		assert.deepStrictEqual(result, { maxRetries: 0, tools: [] });
	});

	it("preserves configured values", () => {
		const result = ToolRetrySchema.parse({ maxRetries: 2, tools: ["web.search", "api"] });
		assert.deepStrictEqual(result, { maxRetries: 2, tools: ["web.search", "api"] });
	});

	it("rejects a negative maxRetries", () => {
		assert.throws(() => ToolRetrySchema.parse({ maxRetries: -1 }));
	});

	it("rejects a non-string entry in tools", () => {
		assert.throws(() => ToolRetrySchema.parse({ tools: [42] }));
	});
});

describe("ResilienceSchema", () => {
	it("defaults both sub-sections to empty objects (leaf schemas apply defaults)", () => {
		const result = ResilienceSchema.parse({});
		assert.deepStrictEqual(result, { modelRetry: {}, toolRetry: {} });
		// The leaf schemas resolve the no-op defaults when applied.
		assert.deepStrictEqual(ModelRetrySchema.parse(result.modelRetry), {
			maxRetries: 0,
			backoffFactor: 2,
			initialDelayMs: 1000,
		});
		assert.deepStrictEqual(ToolRetrySchema.parse(result.toolRetry), { maxRetries: 0, tools: [] });
	});

	it("does not carry a fallbackModel field (delivered via fallbackModels, #2890)", () => {
		const result = ResilienceSchema.parse({ fallbackModel: "azure:gpt-4o" });
		assert.strictEqual("fallbackModel" in result, false);
	});

	it("rejects an invalid nested value", () => {
		assert.throws(() => ResilienceSchema.parse({ modelRetry: { maxRetries: -2 } }));
	});
});

describe("AgentSchema resilience wiring", () => {
	it("wires resilience with an empty default when absent", () => {
		const result = AgentSchema.parse({});
		// Matches the project convention (ConfigSchema uses `.default({})` on
		// sections); the leaf schemas resolve the no-op values on use.
		assert.deepStrictEqual(result.resilience, {});
	});

	it("accepts a configured resilience section", () => {
		const result = AgentSchema.parse({
			resilience: {
				modelRetry: { maxRetries: 2, backoffFactor: 3, initialDelayMs: 250 },
				toolRetry: { maxRetries: 1, tools: ["web.search"] },
			},
		});
		assert.deepStrictEqual(result.resilience.modelRetry, {
			maxRetries: 2,
			backoffFactor: 3,
			initialDelayMs: 250,
		});
		assert.deepStrictEqual(result.resilience.toolRetry, { maxRetries: 1, tools: ["web.search"] });
	});
});

describe("ConfigSchema resilience section", () => {
	it("wires the resilience field on the full config", () => {
		const result = ConfigSchema.parse({
			agent: { resilience: { modelRetry: { maxRetries: 2 } } },
		});
		assert.strictEqual(result.agent.resilience.modelRetry.maxRetries, 2);
	});
});
