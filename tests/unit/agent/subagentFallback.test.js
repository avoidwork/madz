/**
 * Per-subagent fallback chain override tests (#2864).
 *
 * Verifies buildSubagentFallbackMiddleware() semantics (override present →
 * one middleware; empty or absent → none) and that
 * createSubagentDefinitions() attaches the override middleware only to the
 * named subagent's own middleware stack.
 */

import { describe, it } from "node:test";
import assert from "node:assert";

const config = {
	providers: { openai: { model: "gpt-4o" }, azure: { model: "gpt-4o" } },
	subAgentsTemperature: {},
	subAgentsFallbackModels: {},
};

describe("buildSubagentFallbackMiddleware", () => {
	it("returns one middleware for a non-empty override", async () => {
		const { buildSubagentFallbackMiddleware } = await import("../../../src/agent/deepAgents.js");
		const result = buildSubagentFallbackMiddleware(["azure:gpt-4o"], config);
		assert.strictEqual(result.length, 1);
		assert.strictEqual(result[0].name, "ModelFallback");
	});

	it("returns no middleware for an explicit empty override", async () => {
		const { buildSubagentFallbackMiddleware } = await import("../../../src/agent/deepAgents.js");
		assert.deepStrictEqual(buildSubagentFallbackMiddleware([], config), []);
	});

	it("returns no middleware for an absent override", async () => {
		const { buildSubagentFallbackMiddleware } = await import("../../../src/agent/deepAgents.js");
		assert.deepStrictEqual(buildSubagentFallbackMiddleware(undefined, config), []);
	});

	it("throws for an override referencing an unknown provider", async () => {
		const { buildSubagentFallbackMiddleware } = await import("../../../src/agent/deepAgents.js");
		assert.throws(
			() => buildSubagentFallbackMiddleware(["unknown:model"], config),
			/unknown provider/,
		);
	});
});

describe("createSubagentDefinitions fallback overrides", () => {
	it("attaches the override middleware only to the named subagent", async () => {
		const { createSubagentDefinitions } = await import("../../../src/agent/deepAgents.js");
		const { SkillRegistry } = await import("../../../src/skills/registry.js");
		const { getAllAgents } = await import("../../../src/agent/agentDefinitions.js");

		const skillRegistry = new SkillRegistry();
		const allAgents = await getAllAgents();
		const target = allAgents[0].name;

		const definitions = await createSubagentDefinitions([], {}, skillRegistry, {
			...config,
			subAgentsFallbackModels: { [target]: ["azure:gpt-4o"] },
		});

		for (const def of definitions) {
			const hasFallback = def.middleware.some((mw) => mw.name === "ModelFallback");
			if (def.name === target) {
				assert.ok(hasFallback, `Subagent "${target}" should carry a fallback middleware`);
			} else {
				assert.ok(!hasFallback, `Subagent "${def.name}" should not carry a fallback middleware`);
			}
		}
	});

	it("attaches no fallback middleware when no overrides are configured", async () => {
		const { createSubagentDefinitions } = await import("../../../src/agent/deepAgents.js");
		const { SkillRegistry } = await import("../../../src/skills/registry.js");

		const skillRegistry = new SkillRegistry();
		const definitions = await createSubagentDefinitions([], {}, skillRegistry, config);

		for (const def of definitions) {
			assert.ok(
				!def.middleware.some((mw) => mw.name === "ModelFallback"),
				`Subagent "${def.name}" should not carry a fallback middleware without overrides`,
			);
		}
	});

	it("attaches no fallback middleware for an explicit empty override", async () => {
		const { createSubagentDefinitions } = await import("../../../src/agent/deepAgents.js");
		const { SkillRegistry } = await import("../../../src/skills/registry.js");
		const { getAllAgents } = await import("../../../src/agent/agentDefinitions.js");

		const skillRegistry = new SkillRegistry();
		const target = (await getAllAgents())[0].name;

		const definitions = await createSubagentDefinitions([], {}, skillRegistry, {
			...config,
			subAgentsFallbackModels: { [target]: [] },
		});

		const def = definitions.find((d) => d.name === target);
		assert.ok(!def.middleware.some((mw) => mw.name === "ModelFallback"));
	});
});
