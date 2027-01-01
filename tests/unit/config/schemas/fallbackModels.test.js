import { describe, it } from "node:test";
import assert from "node:assert";
import {
	FallbackModelsSchema,
	FallbackModelSpecSchema,
} from "../../../../src/config/schemas/fallbackModels.js";
import { SubAgentsFallbackModelsSchema } from "../../../../src/config/schemas/subAgentsFallbackModels.js";
import { ConfigSchema } from "../../../../src/config/config.js";

describe("FallbackModelSpecSchema", () => {
	it("accepts a provider:model string", () => {
		assert.strictEqual(FallbackModelSpecSchema.parse("azure:gpt-4o"), "azure:gpt-4o");
	});

	it("accepts a model segment containing colons", () => {
		assert.strictEqual(
			FallbackModelSpecSchema.parse("openai:gpt-4o:latest"),
			"openai:gpt-4o:latest",
		);
	});

	it("rejects a spec without a colon", () => {
		assert.throws(() => FallbackModelSpecSchema.parse("gpt-4o"));
	});

	it("rejects an empty provider segment", () => {
		assert.throws(() => FallbackModelSpecSchema.parse(":model"));
	});

	it("rejects an empty model segment", () => {
		assert.throws(() => FallbackModelSpecSchema.parse("provider:"));
	});

	it("rejects whitespace in the provider segment", () => {
		assert.throws(() => FallbackModelSpecSchema.parse("a b:model"));
	});

	it("rejects an empty string", () => {
		assert.throws(() => FallbackModelSpecSchema.parse(""));
	});
});

describe("FallbackModelsSchema", () => {
	it("defaults to an empty array (feature disabled)", () => {
		assert.deepStrictEqual(FallbackModelsSchema.parse(undefined), []);
	});

	it("preserves the declared order", () => {
		const result = FallbackModelsSchema.parse(["azure:gpt-4o", "openai:gpt-4o-mini"]);
		assert.deepStrictEqual(result, ["azure:gpt-4o", "openai:gpt-4o-mini"]);
	});

	it("rejects a chain containing a malformed entry", () => {
		assert.throws(() => FallbackModelsSchema.parse(["azure:gpt-4o", "gpt-4o"]));
	});
});

describe("SubAgentsFallbackModelsSchema", () => {
	it("defaults to an empty record", () => {
		assert.deepStrictEqual(SubAgentsFallbackModelsSchema.parse(undefined), {});
	});

	it("accepts per-subagent override chains", () => {
		const result = SubAgentsFallbackModelsSchema.parse({
			research: ["azure:gpt-4o"],
		});
		assert.deepStrictEqual(result, { research: ["azure:gpt-4o"] });
	});

	it("distinguishes an explicit empty list from an absent key", () => {
		const result = SubAgentsFallbackModelsSchema.parse({ "no-fb": [] });
		assert.deepStrictEqual(result, { "no-fb": [] });
		assert.strictEqual("research" in result, false);
	});

	it("rejects a malformed entry inside an override", () => {
		assert.throws(() => SubAgentsFallbackModelsSchema.parse({ research: ["bad"] }));
	});
});

describe("ConfigSchema fallback sections", () => {
	it("wires fallbackModels and subAgentsFallbackModels with defaults", () => {
		const result = ConfigSchema.parse({});
		assert.deepStrictEqual(result.fallbackModels, []);
		assert.deepStrictEqual(result.subAgentsFallbackModels, {});
	});

	it("accepts configured fallback sections", () => {
		const result = ConfigSchema.parse({
			fallbackModels: ["azure:gpt-4o"],
			subAgentsFallbackModels: { research: ["openai:gpt-4o-mini"] },
		});
		assert.deepStrictEqual(result.fallbackModels, ["azure:gpt-4o"]);
		assert.deepStrictEqual(result.subAgentsFallbackModels, {
			research: ["openai:gpt-4o-mini"],
		});
	});
});
