/**
 * Typed response format integration tests (#2846).
 *
 * Verifies typed results flow through the definition pipeline end to end:
 * each analytical subagent's `responseFormat` parses a representative
 * structured payload for its domain and rejects a malformed payload.
 */

import { describe, it } from "node:test";
import assert from "node:assert";

const ANALYTICAL_AGENTS = ["security-audit", "code-review", "performance", "testing", "debug"];

// Representative structured payloads, one per analytical subagent domain.
const PAYLOADS = {
	"security-audit": {
		summary: "One critical finding.",
		findings: [
			{
				title: "Unpinned dependency",
				severity: "high",
				location: "package.json",
				description: "Dependency range allows a breaking update.",
				remediation: "Pin the version.",
			},
		],
	},
	"code-review": {
		summary: "Two findings.",
		findings: [
			{
				title: "Null deref",
				severity: "high",
				category: "bug",
				location: "src/foo.js:42",
				description: "Missing null check.",
				suggestion: "Guard the access.",
			},
		],
		approved: false,
	},
	performance: {
		summary: "One bottleneck.",
		bottlenecks: [
			{
				title: "N+1 query",
				impact: "high",
				location: "src/db.js:10",
				description: "Query per row.",
				optimization: "Batch the query.",
			},
		],
	},
	testing: {
		summary: "Coverage gaps found.",
		gaps: [
			{
				title: "Untested error path",
				severity: "medium",
				location: "src/bar.js",
				description: "Error branch untested.",
				recommendation: "Add a failure-path test.",
			},
		],
		coverageAssessment: "Adequate for core paths.",
	},
	debug: {
		summary: "Root cause identified.",
		rootCause: "Off-by-one in the window slice.",
		location: "src/agent/deepAgents.js:340",
		fixProposal: "Adjust the slice bound.",
		confidence: "high",
	},
};

describe("Typed response formats (integration)", () => {
	it("should build definitions carrying responseFormat for exactly the analytical agents", async () => {
		const { getAllAgents } = await import("../../../src/agent/agentDefinitions.js");
		const { createSubagentDefinitions } = await import("../../../src/agent/deepAgents.js");
		const { SkillRegistry } = await import("../../../src/skills/registry.js");

		const allAgents = await getAllAgents();
		const skillRegistry = new SkillRegistry();
		const config = { providers: { openai: {} }, subAgentsTemperature: {} };
		const definitions = await createSubagentDefinitions([], {}, skillRegistry, config);

		const withFormat = definitions.filter((def) => def.responseFormat !== undefined);
		assert.deepStrictEqual(
			withFormat.map((def) => def.name).sort(),
			[...ANALYTICAL_AGENTS].sort(),
			"Exactly the five analytical subagents should carry a responseFormat",
		);

		for (const def of definitions) {
			const source = allAgents.find((agent) => agent.name === def.name);
			if (ANALYTICAL_AGENTS.includes(def.name)) {
				assert.strictEqual(
					def.responseFormat,
					source.responseFormat,
					`Subagent "${def.name}" should carry the same responseFormat as its agent definition`,
				);
			} else {
				assert.ok(
					!("responseFormat" in def),
					`Subagent "${def.name}" should not carry a responseFormat key`,
				);
			}
		}
	});

	it("should parse a representative payload for each analytical schema", async () => {
		const { getAllAgents } = await import("../../../src/agent/agentDefinitions.js");
		const allAgents = await getAllAgents();

		for (const agent of allAgents) {
			if (agent.responseFormat === undefined) continue;
			// toolStrategy returns a TypedToolStrategy (an array of ToolStrategy).
			const strategy = agent.responseFormat[0] ?? agent.responseFormat;
			const parsed = strategy.parse(PAYLOADS[agent.name]);
			assert.ok(
				typeof parsed.summary === "string" && parsed.summary.length > 0,
				`${agent.name} schema should parse a representative payload with a summary`,
			);
		}
	});

	it("should reject a malformed payload missing the required summary field", async () => {
		const { getAllAgents } = await import("../../../src/agent/agentDefinitions.js");
		const allAgents = await getAllAgents();

		for (const agent of allAgents) {
			if (agent.responseFormat === undefined) continue;
			const strategy = agent.responseFormat[0] ?? agent.responseFormat;
			assert.throws(
				() => strategy.parse({}),
				(error) => error.constructor.name === "StructuredOutputParsingError",
				`${agent.name} schema should reject a payload without summary`,
			);
		}
	});

	it("should reject a payload with an invalid enum value", async () => {
		const { getAllAgents } = await import("../../../src/agent/agentDefinitions.js");
		const allAgents = await getAllAgents();
		const securityAudit = allAgents.find((agent) => agent.name === "security-audit");
		const strategy = securityAudit.responseFormat[0] ?? securityAudit.responseFormat;

		assert.throws(
			() =>
				strategy.parse({
					summary: "Bad severity.",
					findings: [
						{
							title: "Bad",
							severity: "catastrophic",
							location: "src/foo.js",
							description: "Invalid severity enum value.",
							remediation: "Use a valid severity.",
						},
					],
				}),
			(error) => error.constructor.name === "StructuredOutputParsingError",
			"security-audit schema should reject an invalid severity enum value",
		);
	});
});
