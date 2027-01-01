import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
	ResilienceSchema,
	ModelRetrySchema,
	ToolRetrySchema,
} from "../../../../src/config/schemas/resilience.js";

describe("resilience config schema", () => {
	describe("ModelRetrySchema", () => {
		it("provides defaults when empty", () => {
			const result = ModelRetrySchema.parse({});
			assert.equal(result.maxRetries, 0);
			assert.equal(result.backoffFactor, 2);
			assert.equal(result.initialDelayMs, 1000);
		});

		it("accepts valid values", () => {
			const result = ModelRetrySchema.parse({
				maxRetries: 5,
				backoffFactor: 3,
				initialDelayMs: 500,
			});
			assert.equal(result.maxRetries, 5);
			assert.equal(result.backoffFactor, 3);
			assert.equal(result.initialDelayMs, 500);
		});

		it("rejects negative maxRetries", () => {
			assert.throws(() => ModelRetrySchema.parse({ maxRetries: -1 }));
		});

		it("rejects backoffFactor less than 1", () => {
			assert.throws(() => ModelRetrySchema.parse({ backoffFactor: 0.5 }));
		});

		it("rejects non-positive initialDelayMs", () => {
			assert.throws(() => ModelRetrySchema.parse({ initialDelayMs: 0 }));
			assert.throws(() => ModelRetrySchema.parse({ initialDelayMs: -100 }));
		});

		it("rejects non-integer maxRetries", () => {
			assert.throws(() => ModelRetrySchema.parse({ maxRetries: 1.5 }));
		});
	});

	describe("ToolRetrySchema", () => {
		it("provides defaults when empty", () => {
			const result = ToolRetrySchema.parse({});
			assert.equal(result.maxRetries, 0);
			assert.deepEqual(result.tools, []);
		});

		it("accepts valid values", () => {
			const result = ToolRetrySchema.parse({
				maxRetries: 3,
				tools: ["web-search", "api-call"],
			});
			assert.equal(result.maxRetries, 3);
			assert.deepEqual(result.tools, ["web-search", "api-call"]);
		});

		it("rejects negative maxRetries", () => {
			assert.throws(() => ToolRetrySchema.parse({ maxRetries: -1 }));
		});

		it("rejects non-array tools", () => {
			assert.throws(() => ToolRetrySchema.parse({ tools: "web-search" }));
		});
	});

	describe("ResilienceSchema", () => {
		it("provides defaults when empty", () => {
			const result = ResilienceSchema.parse({});
			assert.equal(result.modelRetry?.maxRetries ?? 0, 0);
			assert.equal(result.modelRetry?.backoffFactor ?? 2, 2);
			assert.equal(result.modelRetry?.initialDelayMs ?? 1000, 1000);
			assert.equal(result.toolRetry?.maxRetries ?? 0, 0);
			assert.deepEqual(result.toolRetry?.tools ?? [], []);
		});

		it("accepts full configuration", () => {
			const result = ResilienceSchema.parse({
				modelRetry: {
					maxRetries: 3,
					backoffFactor: 2.5,
					initialDelayMs: 2000,
				},
				toolRetry: {
					maxRetries: 2,
					tools: ["web-search", "api-call"],
				},
			});
			assert.equal(result.modelRetry.maxRetries, 3);
			assert.equal(result.modelRetry.backoffFactor, 2.5);
			assert.equal(result.modelRetry.initialDelayMs, 2000);
			assert.equal(result.toolRetry.maxRetries, 2);
			assert.deepEqual(result.toolRetry.tools, ["web-search", "api-call"]);
		});

		it("accepts partial configuration with defaults", () => {
			const result = ResilienceSchema.parse({
				modelRetry: { maxRetries: 5 },
			});
			assert.equal(result.modelRetry.maxRetries, 5);
			assert.equal(result.modelRetry.backoffFactor, 2);
			assert.equal(result.modelRetry.initialDelayMs, 1000);
			assert.equal(result.toolRetry?.maxRetries ?? 0, 0);
			assert.deepEqual(result.toolRetry?.tools ?? [], []);
		});
	});
});
