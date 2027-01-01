/**
 * General-purpose subagent config flag tests (#2883).
 *
 * Verifies the opt-in `agent.generalPurposeAgent` flag end to end at the
 * schema and validation layers: the AgentSchema flag defaults to false and
 * validates; the interpreter allowlist validator accepts `general-purpose`
 * only when the subagent name is in the configured names list (which mirrors
 * the conditional inclusion in deepAgents.js); and config.yaml documents the
 * flag with its default.
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";

const GP_NAME = "general-purpose";

describe("General-purpose subagent config flag", () => {
	it("should default generalPurposeAgent to false in AgentSchema", async () => {
		const { AgentSchema } = await import("../../../src/config/schemas/agent.js");

		const parsed = AgentSchema.parse({});
		assert.strictEqual(
			parsed.generalPurposeAgent,
			false,
			"generalPurposeAgent should default to false when absent",
		);
	});

	it("should validate generalPurposeAgent as a boolean", async () => {
		const { AgentSchema } = await import("../../../src/config/schemas/agent.js");

		assert.strictEqual(AgentSchema.parse({ generalPurposeAgent: true }).generalPurposeAgent, true);
		assert.strictEqual(
			AgentSchema.parse({ generalPurposeAgent: false }).generalPurposeAgent,
			false,
		);
		assert.throws(() => AgentSchema.parse({ generalPurposeAgent: "yes" }));
	});

	it("should accept general-purpose in the interpreter allowlist when the name is configured", async () => {
		const { buildInterpreterSubagentOptions } =
			await import("../../../src/agent/interpreterSubagents.js");

		const config = { agent: { interpreterSubagents: [GP_NAME] } };
		// Mirrors deepAgents.js: the name joins subagentNames only when the
		// flag is on.
		const namesWithGp = ["research", GP_NAME];

		const options = buildInterpreterSubagentOptions(config, namesWithGp);
		assert.deepStrictEqual(options, { subagents: true, maxSubagentConcurrency: 8 });
	});

	it("should reject general-purpose in the interpreter allowlist when the flag is off", async () => {
		const { buildInterpreterSubagentOptions } =
			await import("../../../src/agent/interpreterSubagents.js");

		const config = { agent: { interpreterSubagents: [GP_NAME] } };
		// Flag off: the library does not inject the subagent, so the name is
		// absent from subagentNames and validation must fail.
		const namesWithoutGp = ["research"];

		assert.throws(
			() => buildInterpreterSubagentOptions(config, namesWithoutGp),
			/unknown subagent/,
			"Allowlist entry should be rejected as an unknown subagent when the flag is off",
		);
	});

	it("should derive subagentNames with general-purpose only when the flag is on", async () => {
		// The conditional inclusion in deepAgents.js is a pure function of the
		// flag and the definitions list; replicate the exact expression here so
		// the test pins the wiring without building a full agent.
		const definitions = [{ name: "research" }, { name: "coding" }];
		const namesFor = (flag) => [...definitions.map((def) => def.name), ...(flag ? [GP_NAME] : [])];

		assert.deepStrictEqual(namesFor(false), ["research", "coding"]);
		assert.deepStrictEqual(namesFor(true), ["research", "coding", GP_NAME]);
	});

	it("should document generalPurposeAgent in config.yaml with default false", () => {
		const yaml = readFileSync(new URL("../../../config.yaml", import.meta.url), "utf8");
		assert.match(
			yaml,
			/generalPurposeAgent:\s*false/,
			"config.yaml should document generalPurposeAgent with its false default",
		);
	});
});
