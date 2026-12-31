/**
 * Subagent fork mode tests (#2848).
 *
 * Verifies the fork-mode pipeline end to end at the definition layer:
 * the static config table marks exactly code-review, debug, and research as
 * fork-capable; the AgentSchema flag defaults to false and validates; and
 * createSubagentDefinitions() gates `mode` passthrough on the flag.
 */

import { describe, it } from "node:test";
import assert from "node:assert";

const FORK_AGENTS = ["code-review", "debug", "research"];

describe("Subagent fork mode", () => {
	it("should mark exactly the fork-capable agents in the built definitions", async () => {
		const { getAllAgents } = await import("../../../src/agent/agentDefinitions.js");

		const allAgents = await getAllAgents();
		const withMode = allAgents.filter((agent) => agent.mode !== undefined);
		assert.deepStrictEqual(
			withMode.map((agent) => agent.name).sort(),
			[...FORK_AGENTS].sort(),
			"Exactly code-review, debug, and research should declare fork mode",
		);

		for (const agent of allAgents) {
			if (FORK_AGENTS.includes(agent.name)) {
				assert.strictEqual(agent.mode, "fork", `Agent "${agent.name}" should declare mode "fork"`);
			} else {
				assert.ok(!("mode" in agent), `Agent "${agent.name}" should not carry a mode key`);
			}
		}
	});

	it("should strip mode from all definitions when subagentForkMode is off", async () => {
		const { createSubagentDefinitions } = await import("../../../src/agent/deepAgents.js");
		const { SkillRegistry } = await import("../../../src/skills/registry.js");

		const skillRegistry = new SkillRegistry();
		const config = {
			providers: { openai: {} },
			subAgentsTemperature: {},
			agent: { subagentForkMode: false },
		};
		const definitions = await createSubagentDefinitions([], {}, skillRegistry, config);

		for (const def of definitions) {
			assert.ok(
				!("mode" in def),
				`Subagent "${def.name}" should not carry a mode key when the flag is off`,
			);
		}
	});

	it("should strip mode when the agent config section is absent", async () => {
		const { createSubagentDefinitions } = await import("../../../src/agent/deepAgents.js");
		const { SkillRegistry } = await import("../../../src/skills/registry.js");

		const skillRegistry = new SkillRegistry();
		const config = { providers: { openai: {} }, subAgentsTemperature: {} };
		const definitions = await createSubagentDefinitions([], {}, skillRegistry, config);

		for (const def of definitions) {
			assert.ok(
				!("mode" in def),
				`Subagent "${def.name}" should not carry a mode key without agent config`,
			);
		}
	});

	it("should forward mode: fork for fork-capable agents when the flag is on", async () => {
		const { createSubagentDefinitions } = await import("../../../src/agent/deepAgents.js");
		const { SkillRegistry } = await import("../../../src/skills/registry.js");

		const skillRegistry = new SkillRegistry();
		const config = {
			providers: { openai: {} },
			subAgentsTemperature: {},
			agent: { subagentForkMode: true },
		};
		const definitions = await createSubagentDefinitions([], {}, skillRegistry, config);

		const withMode = definitions.filter((def) => def.mode !== undefined);
		assert.deepStrictEqual(
			withMode.map((def) => def.name).sort(),
			[...FORK_AGENTS].sort(),
			"Exactly the fork-capable subagents should carry mode when the flag is on",
		);
		for (const def of withMode) {
			assert.strictEqual(def.mode, "fork", `Subagent "${def.name}" should carry mode "fork"`);
		}

		for (const def of definitions) {
			if (!FORK_AGENTS.includes(def.name)) {
				assert.ok(!("mode" in def), `Subagent "${def.name}" should not carry a mode key`);
			}
		}
	});

	it("should default subagentForkMode to false in the agent schema", async () => {
		const { AgentSchema } = await import("../../../src/config/schemas/agent.js");

		const result = AgentSchema.parse({});
		assert.strictEqual(result.subagentForkMode, false);
	});

	it("should accept subagentForkMode true and reject non-boolean values", async () => {
		const { AgentSchema } = await import("../../../src/config/schemas/agent.js");

		assert.strictEqual(AgentSchema.parse({ subagentForkMode: true }).subagentForkMode, true);
		assert.strictEqual(AgentSchema.safeParse({ subagentForkMode: "yes" }).success, false);
		assert.strictEqual(AgentSchema.safeParse({ subagentForkMode: 1 }).success, false);
	});
});
