/**
 * Per-subagent interruptOn override tests (#2873).
 *
 * Verifies the interrupt-policy resolution semantics in
 * createSubagentDefinitions() (config override wins over the definition
 * field; absent key inherits; empty object disables) and the build-time
 * tool-name validation in validateInterruptToolNames().
 */

import { describe, it } from "node:test";
import assert from "node:assert";

const config = {
	providers: { openai: { model: "gpt-4o" } },
	subAgentsTemperature: {},
	subAgentsFallbackModels: {},
	subAgentsInterruptOn: {},
};

describe("validateInterruptToolNames", () => {
	it("accepts policy tool names present in the subagent's tool set", async () => {
		const { validateInterruptToolNames } = await import("../../../src/agent/deepAgents.js");
		assert.doesNotThrow(() =>
			validateInterruptToolNames("coding", { write_file: true }, ["write_file", "read_file"]),
		);
	});

	it("throws for a tool name the subagent does not carry", async () => {
		const { validateInterruptToolNames } = await import("../../../src/agent/deepAgents.js");
		assert.throws(
			() => validateInterruptToolNames("coding", { delete_everything: true }, ["write_file"]),
			/coding.*delete_everything|delete_everything.*coding/s,
		);
	});

	it("skips validation when the subagent carries no tools", async () => {
		const { validateInterruptToolNames } = await import("../../../src/agent/deepAgents.js");
		assert.doesNotThrow(() => validateInterruptToolNames("coding", { write_file: true }, []));
	});
});

describe("createSubagentDefinitions interrupt overrides", () => {
	it("applies the config override to the named subagent only", async () => {
		const { createSubagentDefinitions } = await import("../../../src/agent/deepAgents.js");
		const { SkillRegistry } = await import("../../../src/skills/registry.js");
		const { getAllAgents } = await import("../../../src/agent/agentDefinitions.js");

		const skillRegistry = new SkillRegistry();
		const target = (await getAllAgents())[0].name;

		// `clarify` is classified for the coding subagent, so a tool instance
		// named `clarify` lands in its filtered tool set and passes validation.
		const { tool } = await import("langchain");
		const clarifyTool = tool(async () => "ok", "clarify stub for interrupt tests");
		clarifyTool.name = "clarify";

		const definitions = await createSubagentDefinitions([clarifyTool], {}, skillRegistry, {
			...config,
			subAgentsInterruptOn: { [target]: { clarify: true } },
		});

		for (const def of definitions) {
			if (def.name === target) {
				assert.deepStrictEqual(def.interruptOn, { clarify: true });
			} else {
				assert.strictEqual(
					"interruptOn" in def,
					false,
					`Subagent "${def.name}" should not carry an interruptOn key`,
				);
			}
		}
	});

	it("omits the interruptOn key when no override or definition field exists", async () => {
		const { createSubagentDefinitions } = await import("../../../src/agent/deepAgents.js");
		const { SkillRegistry } = await import("../../../src/skills/registry.js");

		const skillRegistry = new SkillRegistry();
		const definitions = await createSubagentDefinitions([], {}, skillRegistry, config);

		for (const def of definitions) {
			assert.strictEqual(
				"interruptOn" in def,
				false,
				`Subagent "${def.name}" should inherit (no interruptOn key) without overrides`,
			);
		}
	});

	it("preserves an explicit empty policy (disables interrupts)", async () => {
		const { createSubagentDefinitions } = await import("../../../src/agent/deepAgents.js");
		const { SkillRegistry } = await import("../../../src/skills/registry.js");
		const { getAllAgents } = await import("../../../src/agent/agentDefinitions.js");

		const skillRegistry = new SkillRegistry();
		const target = (await getAllAgents())[0].name;

		const definitions = await createSubagentDefinitions([], {}, skillRegistry, {
			...config,
			subAgentsInterruptOn: { [target]: {} },
		});

		const def = definitions.find((d) => d.name === target);
		assert.deepStrictEqual(def.interruptOn, {});
	});

	it("throws for an override naming a tool the subagent does not carry", async () => {
		const { createSubagentDefinitions } = await import("../../../src/agent/deepAgents.js");
		const { SkillRegistry } = await import("../../../src/skills/registry.js");
		const { getAllAgents } = await import("../../../src/agent/agentDefinitions.js");

		const skillRegistry = new SkillRegistry();
		const target = (await getAllAgents())[0].name;

		// Supply a tool classified for the subagent so its filtered tool set is
		// non-empty, then name a tool absent from that set in the policy.
		const { tool } = await import("langchain");
		const clarifyTool = tool(async () => "ok", "clarify stub for interrupt tests");
		clarifyTool.name = "clarify";

		await assert.rejects(
			() =>
				createSubagentDefinitions([clarifyTool], {}, skillRegistry, {
					...config,
					subAgentsInterruptOn: { [target]: { unknown_tool: true } },
				}),
			/unknown_tool/,
		);
	});
});
