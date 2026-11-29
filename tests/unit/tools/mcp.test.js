import { describe, it } from "node:test";
import assert from "node:assert";
import { mcpImpl } from "../../../src/tools/mcp/index.js";

describe("tools - mcp", () => {
	it("returns an empty summary when no servers are configured", async () => {
		const result = await mcpImpl({}, { mcpConfig: {} });
		assert.deepStrictEqual(result, {});
	});

	it("returns an empty summary when mcpConfig is absent", async () => {
		const result = await mcpImpl({});
		assert.deepStrictEqual(result, {});
	});

	it("enumerates configured servers with their connection details", async () => {
		const config = {
			docs: {
				transport: "http",
				url: "https://example.com/mcp",
				headers: { "X-Test": "1" },
				agents: ["search"],
			},
		};
		const result = await mcpImpl({}, { mcpConfig: config });
		assert.deepStrictEqual(result.docs.transport, "http");
		assert.deepStrictEqual(result.docs.url, "https://example.com/mcp");
		assert.deepStrictEqual(result.docs.headers, { "X-Test": "1" });
		assert.deepStrictEqual(result.docs.agents, ["search"]);
		assert.deepStrictEqual(result.docs.tools, []);
	});

	it("surfaces stdio command and args", async () => {
		const config = {
			local: { transport: "stdio", command: "npx", args: ["-y", "server"] },
		};
		const result = await mcpImpl({}, { mcpConfig: config });
		assert.deepStrictEqual(result.local.command, "npx");
		assert.deepStrictEqual(result.local.args, ["-y", "server"]);
	});

	it("filters to a single server by name", async () => {
		const config = {
			a: { transport: "stdio", command: "a" },
			b: { transport: "stdio", command: "b" },
		};
		const result = await mcpImpl({ server: "b" }, { mcpConfig: config });
		assert.deepStrictEqual(Object.keys(result), ["b"]);
	});

	it("returns an empty result when the filter matches no server", async () => {
		const config = { a: { transport: "stdio", command: "a" } };
		const result = await mcpImpl({ server: "nope" }, { mcpConfig: config });
		assert.deepStrictEqual(result, {});
	});

	it("lists all discovered tools regardless of server name prefix", async () => {
		const config = { docs: { transport: "http", url: "https://example.com/mcp" } };
		const adapter = {
			config: { servers: { docs: {} } },
			listTools: async () => [
				{ name: "docs_search" },
				{ name: "docs_read" },
				{ name: "other_tool" },
			],
		};
		const result = await mcpImpl({}, { mcpConfig: config, mcpAdapters: [adapter] });
		assert.deepStrictEqual(result.docs.tools, ["docs_search", "docs_read", "other_tool"]);
	});

	it("lists tools that are not prefixed with the server name", async () => {
		const config = { docs: { transport: "http", url: "https://example.com/mcp" } };
		const adapter = {
			config: { servers: { docs: {} } },
			listTools: async () => [{ name: "other_tool" }],
		};
		const result = await mcpImpl({}, { mcpConfig: config, mcpAdapters: [adapter] });
		assert.deepStrictEqual(result.docs.tools, ["other_tool"]);
	});

	it("returns an error field when no adapter is attached", async () => {
		const config = { docs: { transport: "http", url: "https://example.com/mcp" } };
		const result = await mcpImpl({}, { mcpConfig: config });
		assert.ok(result.docs.error);
	});

	it("returns a graceful error field when the adapter throws", async () => {
		const config = { docs: { transport: "http", url: "https://example.com/mcp" } };
		const adapter = {
			config: { servers: { docs: {} } },
			listTools: async () => {
				throw new Error("connection failed");
			},
		};
		const result = await mcpImpl({}, { mcpConfig: config, mcpAdapters: [adapter] });
		assert.deepStrictEqual(result.docs.error, "connection failed");
	});
});
