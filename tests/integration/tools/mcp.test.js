import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { join } from "node:path";
import { buildToolConfig } from "../../../src/tools/index.js";

/**
 * Integration tests for the `mcp` tool.
 *
 * These spin up a real stdio MCP server (tests/fixtures/mcp-server.mjs) via
 * `buildToolConfig()` and verify that the registered `mcp` tool enumerates the
 * configured server and lists its discovered tools end-to-end.
 */

const FIXTURE_SERVER = join(process.cwd(), "tests", "fixtures", "mcp-server.mjs");

describe("mcp tool (integration)", () => {
	let tools;
	let mcpTool;

	before(async () => {
		const config = {
			appPath: process.cwd(),
			mcp: {
				"madz-test": {
					transport: "stdio",
					command: "node",
					args: [FIXTURE_SERVER],
					agents: ["coding", "search"],
				},
			},
		};

		tools = await buildToolConfig({
			permissions: ["filesystem:read", "filesystem:write", "network:outbound"],
			maxReadSize: 1024 * 1024,
			config,
		});

		mcpTool = tools.find((t) => t.name === "mcp");
	});

	after(async () => {
		if (tools?.mcpAdapters) {
			for (const adapter of tools.mcpAdapters) {
				await adapter.close();
			}
		}
	});

	it("registers the mcp tool", () => {
		assert.ok(mcpTool, "should register the mcp tool");
		assert.ok(typeof mcpTool.invoke === "function", "mcp tool should be invokable");
	});

	it("enumerates the configured server and its discovered tools", async () => {
		const result = await mcpTool.invoke({ action: "list" });
		assert.ok(result["madz-test"], "should include the configured server");
		assert.deepStrictEqual(result["madz-test"].transport, "stdio");
		assert.deepStrictEqual(result["madz-test"].agents, ["coding", "search"]);
		assert.ok(
			result["madz-test"].tools.includes("madz-test_add"),
			"should list the discovered 'add' tool",
		);
		assert.ok(
			result["madz-test"].tools.includes("madz-test_greet"),
			"should list the discovered 'greet' tool",
		);
	});

	it("filters to a single server by name", async () => {
		const result = await mcpTool.invoke({ action: "list", server: "madz-test" });
		assert.deepStrictEqual(Object.keys(result), ["madz-test"]);
	});

	it("returns an empty result for an unknown server filter", async () => {
		const result = await mcpTool.invoke({ action: "list", server: "nope" });
		assert.deepStrictEqual(result, {});
	});
});
