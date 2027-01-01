import { describe, it } from "node:test";
import assert from "node:assert";
import { createAsyncSubagentDefinitions } from "../../../src/agent/deepAgents.js";

describe("createAsyncSubagentDefinitions - fork mode toggle", () => {
	it("strips mode: fork when subagentForkMode is false (default)", () => {
		const config = {
			subAgentsAsync: {
				worker: { graphId: "g1", mode: "fork" },
			},
			agent: { subagentForkMode: false },
		};
		const defs = createAsyncSubagentDefinitions(config);
		assert.strictEqual(defs.length, 1);
		assert.strictEqual(defs[0].mode, undefined);
	});

	it("strips mode: fork when subagentForkMode is absent", () => {
		const config = {
			subAgentsAsync: {
				worker: { graphId: "g1", mode: "fork" },
			},
		};
		const defs = createAsyncSubagentDefinitions(config);
		assert.strictEqual(defs.length, 1);
		assert.strictEqual(defs[0].mode, undefined);
	});

	it("preserves mode: fork when subagentForkMode is true", () => {
		const config = {
			subAgentsAsync: {
				worker: { graphId: "g1", mode: "fork" },
			},
			agent: { subagentForkMode: true },
		};
		const defs = createAsyncSubagentDefinitions(config);
		assert.strictEqual(defs.length, 1);
		assert.strictEqual(defs[0].mode, "fork");
	});

	it("preserves mode: isolated regardless of toggle", () => {
		const config = {
			subAgentsAsync: {
				worker: { graphId: "g1", mode: "isolated" },
			},
			agent: { subagentForkMode: false },
		};
		const defs = createAsyncSubagentDefinitions(config);
		assert.strictEqual(defs.length, 1);
		assert.strictEqual(defs[0].mode, "isolated");
	});

	it("does not disturb other fields when stripping fork mode", () => {
		const config = {
			subAgentsAsync: {
				worker: {
					graphId: "g1",
					mode: "fork",
					url: "https://agent.example.com/run",
					notifyParent: true,
				},
			},
			agent: { subagentForkMode: false },
		};
		const defs = createAsyncSubagentDefinitions(config);
		assert.strictEqual(defs.length, 1);
		assert.strictEqual(defs[0].mode, undefined);
		assert.strictEqual(defs[0].graphId, "g1");
		assert.strictEqual(defs[0].url, "https://agent.example.com/run");
		assert.strictEqual(defs[0].notifyParent, true);
	});

	it("returns empty array when subAgentsAsync is empty", () => {
		const config = { subAgentsAsync: {}, agent: { subagentForkMode: true } };
		const defs = createAsyncSubagentDefinitions(config);
		assert.deepStrictEqual(defs, []);
	});
});
