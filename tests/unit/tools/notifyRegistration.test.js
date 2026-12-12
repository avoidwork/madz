import { describe, it } from "node:test";
import assert from "node:assert";
import {
	TOOLS,
	TOOL_PERMISSIONS,
	TOOL_CLASSIFICATIONS,
	ORCHESTRATOR_TOOLS,
	buildToolConfig,
} from "../../../src/tools/index.js";

const NET = ["network:outbound"];

describe("notify registration", () => {
	it("is present in the TOOLS map", () => {
		assert.ok("notify" in TOOLS);
		assert.strictEqual(TOOLS.notify.name, "notify");
	});

	it("requires network:outbound", () => {
		assert.deepStrictEqual(TOOL_PERMISSIONS.notify, NET);
	});

	it("has a classification", () => {
		assert.ok(Array.isArray(TOOL_CLASSIFICATIONS.notify));
		assert.ok(TOOL_CLASSIFICATIONS.notify.length > 0);
	});

	it("is reachable from the orchestrator", () => {
		assert.ok(ORCHESTRATOR_TOOLS.includes("notify"));
	});
});

describe("registry exhaustiveness", () => {
	it("every tool has a permission entry", () => {
		const missing = Object.keys(TOOLS).filter((name) => !(name in TOOL_PERMISSIONS));
		assert.deepStrictEqual(missing, []);
	});

	it("every tool has a classification entry", () => {
		const missing = Object.keys(TOOLS).filter((name) => !(name in TOOL_CLASSIFICATIONS));
		assert.deepStrictEqual(missing, []);
	});
});

describe("buildToolConfig gating", () => {
	const names = (tools) => tools.map((t) => t?.name).filter(Boolean);

	it("is absent when notify is disabled", async () => {
		const tools = await buildToolConfig({
			permissions: NET,
			config: { notify: { enabled: false } },
		});
		assert.ok(!names(tools).includes("notify"));
	});

	it("is absent when there is no notify section", async () => {
		const tools = await buildToolConfig({ permissions: NET, config: {} });
		assert.ok(!names(tools).includes("notify"));
	});

	it("is present when enabled with the permission granted", async () => {
		const tools = await buildToolConfig({
			permissions: NET,
			config: { notify: { enabled: true } },
		});
		assert.ok(names(tools).includes("notify"));
	});

	it("is absent when enabled but the permission is missing", async () => {
		const tools = await buildToolConfig({ permissions: [], config: { notify: { enabled: true } } });
		assert.ok(!names(tools).includes("notify"));
	});
});
