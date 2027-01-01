import { describe, it } from "node:test";
import assert from "node:assert";
import {
	InterruptOnConfigSchema,
	SubAgentsInterruptOnSchema,
} from "../../../../src/config/schemas/subAgentsInterruptOn.js";
import { ConfigSchema } from "../../../../src/config/config.js";

describe("InterruptOnConfigSchema", () => {
	it("accepts a boolean gate", () => {
		assert.strictEqual(InterruptOnConfigSchema.parse(true), true);
		assert.strictEqual(InterruptOnConfigSchema.parse(false), false);
	});

	it("accepts an InterruptOnConfig object", () => {
		const result = InterruptOnConfigSchema.parse({
			allowedDecisions: ["approve", "edit"],
			description: "Confirm this write",
		});
		assert.deepStrictEqual(result, {
			allowedDecisions: ["approve", "edit"],
			description: "Confirm this write",
		});
	});

	it("accepts an empty object (disable gate)", () => {
		assert.deepStrictEqual(InterruptOnConfigSchema.parse({}), {});
	});

	it("preserves unknown fields (permissive per design decision 5)", () => {
		const result = InterruptOnConfigSchema.parse({ futureField: 42 });
		assert.strictEqual(result.futureField, 42);
	});

	it("rejects a non-boolean non-object value", () => {
		assert.throws(() => InterruptOnConfigSchema.parse("yes"));
		assert.throws(() => InterruptOnConfigSchema.parse(1));
	});
});

describe("SubAgentsInterruptOnSchema", () => {
	it("defaults to an empty record", () => {
		assert.deepStrictEqual(SubAgentsInterruptOnSchema.parse(undefined), {});
	});

	it("accepts per-subagent interrupt policies", () => {
		const result = SubAgentsInterruptOnSchema.parse({
			coding: { write_file: true, read_file: false },
			research: { web_search: { allowedDecisions: ["approve"] } },
		});
		assert.deepStrictEqual(result, {
			coding: { write_file: true, read_file: false },
			research: { web_search: { allowedDecisions: ["approve"] } },
		});
	});

	it("distinguishes an explicit empty policy from an absent key", () => {
		const result = SubAgentsInterruptOnSchema.parse({ coding: {} });
		assert.deepStrictEqual(result, { coding: {} });
		assert.strictEqual("research" in result, false);
	});

	it("rejects a malformed policy entry", () => {
		assert.throws(() => SubAgentsInterruptOnSchema.parse({ coding: "always" }));
		assert.throws(() => SubAgentsInterruptOnSchema.parse({ coding: { write_file: 1 } }));
	});
});

describe("ConfigSchema interrupt section", () => {
	it("wires subAgentsInterruptOn with an empty default", () => {
		const result = ConfigSchema.parse({});
		assert.deepStrictEqual(result.subAgentsInterruptOn, {});
	});

	it("accepts a configured subAgentsInterruptOn section", () => {
		const result = ConfigSchema.parse({
			subAgentsInterruptOn: { coding: { write_file: true } },
		});
		assert.deepStrictEqual(result.subAgentsInterruptOn, {
			coding: { write_file: true },
		});
	});
});
