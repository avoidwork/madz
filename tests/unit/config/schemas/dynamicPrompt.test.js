import { describe, it } from "node:test";
import assert from "node:assert";
import {
	DynamicPromptSchema,
	DynamicPromptFragmentSchema,
} from "../../../../src/config/schemas/dynamicPrompt.js";
import { ConfigSchema } from "../../../../src/config/config.js";

describe("DynamicPromptSchema", () => {
	it("applies production-safe defaults", () => {
		const result = DynamicPromptSchema.parse({});
		assert.strictEqual(result.enabled, false);
		assert.strictEqual(result.maxSectionChars, 8000);
		assert.deepStrictEqual(result.fragments, []);
	});

	it("accepts valid fragments unchanged", () => {
		const result = DynamicPromptSchema.parse({
			enabled: true,
			fragments: [{ when: { featureFlag: "advancedMode" }, text: "Use advanced mode." }],
		});
		assert.strictEqual(result.enabled, true);
		assert.strictEqual(result.fragments.length, 1);
		assert.strictEqual(result.fragments[0].when.featureFlag, "advancedMode");
		assert.strictEqual(result.fragments[0].text, "Use advanced mode.");
	});

	it("rejects a fragment missing text", () => {
		assert.throws(() => DynamicPromptFragmentSchema.parse({ when: { featureFlag: "x" } }));
	});

	it("rejects a fragment with a non-string featureFlag", () => {
		assert.throws(() =>
			DynamicPromptFragmentSchema.parse({
				when: { featureFlag: 1 },
				text: "x",
			}),
		);
	});

	it("rejects an empty featureFlag or empty text", () => {
		assert.throws(() =>
			DynamicPromptFragmentSchema.parse({
				when: { featureFlag: "" },
				text: "x",
			}),
		);
		assert.throws(() =>
			DynamicPromptFragmentSchema.parse({ when: { featureFlag: "x" }, text: "" }),
		);
	});

	it("rejects a non-positive maxSectionChars", () => {
		assert.throws(() => DynamicPromptSchema.parse({ maxSectionChars: 0 }));
	});
});

describe("ConfigSchema dynamicPrompt wiring", () => {
	it("exposes dynamicPrompt with defaults", () => {
		const result = ConfigSchema.parse({});
		assert.ok(result.dynamicPrompt, "dynamicPrompt section exists");
		assert.strictEqual(result.dynamicPrompt.enabled, false);
		assert.deepStrictEqual(result.dynamicPrompt.fragments, []);
	});
});
