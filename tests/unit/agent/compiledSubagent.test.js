import { describe, it } from "node:test";
import assert from "node:assert";
import { createCompiledSubagentDefinition } from "../../../src/agent/deepAgents.js";

// A minimal fake compiled graph (truthy object).
const FAKE_GRAPH = Object.freeze({ invoke: () => "result" });

describe("createCompiledSubagentDefinition", () => {
	it("returns a valid CompiledSubAgent shape", () => {
		const def = createCompiledSubagentDefinition({
			name: "workflow-agent",
			description: "A compiled graph subagent",
			graph: FAKE_GRAPH,
		});
		assert.strictEqual(def.name, "workflow-agent");
		assert.strictEqual(def.description, "A compiled graph subagent");
		assert.strictEqual(def.runnable, FAKE_GRAPH);
		assert.strictEqual(def.mode, undefined);
	});

	it("preserves mode when provided and toggle is on", () => {
		const def = createCompiledSubagentDefinition({
			name: "fork-agent",
			description: "Fork mode agent",
			graph: FAKE_GRAPH,
			mode: "fork",
			config: { agent: { subagentForkMode: true } },
		});
		assert.strictEqual(def.mode, "fork");
	});

	it("strips fork mode when toggle is off", () => {
		const def = createCompiledSubagentDefinition({
			name: "fork-agent",
			description: "Fork mode agent",
			graph: FAKE_GRAPH,
			mode: "fork",
			config: { agent: { subagentForkMode: false } },
		});
		assert.strictEqual(def.mode, undefined);
	});

	it("strips fork mode when toggle is absent (default off)", () => {
		const def = createCompiledSubagentDefinition({
			name: "fork-agent",
			description: "Fork mode agent",
			graph: FAKE_GRAPH,
			mode: "fork",
		});
		assert.strictEqual(def.mode, undefined);
	});

	it("preserves isolated mode regardless of toggle", () => {
		const def = createCompiledSubagentDefinition({
			name: "iso-agent",
			description: "Isolated agent",
			graph: FAKE_GRAPH,
			mode: "isolated",
		});
		assert.strictEqual(def.mode, "isolated");
	});

	it("throws TypeError when name is missing", () => {
		assert.throws(
			() =>
				createCompiledSubagentDefinition({
					description: "desc",
					graph: FAKE_GRAPH,
				}),
			{ name: "TypeError", message: /name must be a non-empty string/ },
		);
	});

	it("throws TypeError when name is empty", () => {
		assert.throws(
			() =>
				createCompiledSubagentDefinition({
					name: "",
					description: "desc",
					graph: FAKE_GRAPH,
				}),
			{ name: "TypeError" },
		);
	});

	it("throws TypeError when description is missing", () => {
		assert.throws(
			() =>
				createCompiledSubagentDefinition({
					name: "agent",
					graph: FAKE_GRAPH,
				}),
			{ name: "TypeError", message: /description must be a non-empty string/ },
		);
	});

	it("throws TypeError when graph is missing", () => {
		assert.throws(
			() =>
				createCompiledSubagentDefinition({
					name: "agent",
					description: "desc",
				}),
			{ name: "TypeError", message: /graph is required/ },
		);
	});

	it("throws TypeError when both prompt and graph are present", () => {
		assert.throws(
			() =>
				createCompiledSubagentDefinition({
					name: "agent",
					description: "desc",
					graph: FAKE_GRAPH,
					prompt: "You are a helpful agent",
				}),
			{ name: "TypeError", message: /cannot carry both prompt and graph/ },
		);
	});

	it("throws TypeError when both systemPrompt and graph are present", () => {
		assert.throws(
			() =>
				createCompiledSubagentDefinition({
					name: "agent",
					description: "desc",
					graph: FAKE_GRAPH,
					systemPrompt: "You are a helpful agent",
				}),
			{ name: "TypeError", message: /cannot carry both prompt and graph/ },
		);
	});
});
