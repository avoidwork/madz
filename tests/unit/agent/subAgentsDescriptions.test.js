import { describe, it } from "node:test";
import assert from "node:assert";
import { SubAgentsDescriptionsSchema } from "../../../src/config/schemas/subAgentsDescriptions.js";

describe("SubAgentsDescriptionsSchema", () => {
	it("defaults to an empty object", () => {
		const result = SubAgentsDescriptionsSchema.parse(undefined);
		assert.deepStrictEqual(result, {});
	});

	it("accepts valid overrides", () => {
		const result = SubAgentsDescriptionsSchema.parse({
			research: "Deep multi-source research",
			"code-review": "Structured review of bugs and security",
		});
		assert.strictEqual(result.research, "Deep multi-source research");
		assert.strictEqual(result["code-review"], "Structured review of bugs and security");
	});

	it("rejects an empty string override", () => {
		assert.throws(() =>
			SubAgentsDescriptionsSchema.parse({ research: "" }),
		);
	});

	it("rejects a non-string value", () => {
		assert.throws(() =>
			SubAgentsDescriptionsSchema.parse({ research: 42 }),
		);
	});

	it("accepts an override with newlines", () => {
		const result = SubAgentsDescriptionsSchema.parse({
			research: "Line one\nLine two",
		});
		assert.strictEqual(result.research, "Line one\nLine two");
	});
});

describe("description override application", () => {
	// Test the logic that applies the override at definition construction.
	function buildDescription(agentDef, config) {
		const agentDescription = config.subAgentsDescriptions?.[agentDef.name];
		const baseDescription = agentDescription || agentDef.description;
		const toolList = " Tools: read, write";
		return `${baseDescription}${toolList}`;
	}

	it("uses the override when present", () => {
		const agentDef = { name: "research", description: "Generated description" };
		const config = { subAgentsDescriptions: { research: "Custom description" } };
		const result = buildDescription(agentDef, config);
		assert.ok(result.startsWith("Custom description"));
		assert.ok(!result.includes("Generated"));
	});

	it("uses the generated description when no override", () => {
		const agentDef = { name: "research", description: "Generated description" };
		const config = { subAgentsDescriptions: {} };
		const result = buildDescription(agentDef, config);
		assert.ok(result.startsWith("Generated description"));
	});

	it("uses the generated description when config section is absent", () => {
		const agentDef = { name: "research", description: "Generated description" };
		const config = {};
		const result = buildDescription(agentDef, config);
		assert.ok(result.startsWith("Generated description"));
	});

	it("appends tool list after the override", () => {
		const agentDef = { name: "research", description: "Gen" };
		const config = { subAgentsDescriptions: { research: "Custom" } };
		const result = buildDescription(agentDef, config);
		assert.strictEqual(result, "Custom Tools: read, write");
	});
});