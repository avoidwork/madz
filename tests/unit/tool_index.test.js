import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";

describe("tools - buildToolConfig", () => {
	it("TOOL_PERMISSIONS contains all expected tools", async () => {
		const { TOOL_PERMISSIONS } = await import("../../src/tools/index.js");
		const expectedTools = [
			"process",
			"searchSession",
			"clarify",
			"searchWeb",
			"image",
			"cronJob",
			"textToSpeech",
			"sampling",
			"date",
			"agents",
			"createSkill",
			"memory",
			"discovery",
		];
		for (const tool of expectedTools) {
			assert.ok(TOOL_PERMISSIONS[tool], `Expected TOOL_PERMISSIONS to have ${tool}`);
		}
	});

	it("clarify requires no permissions (always registered; logging is best-effort)", async () => {
		const { TOOL_PERMISSIONS } = await import("../../src/tools/index.js");
		assert.deepStrictEqual(TOOL_PERMISSIONS.clarify, []);
	});

	it("sampling has filesystem:write permission", async () => {
		const { TOOL_PERMISSIONS } = await import("../../src/tools/index.js");
		assert.deepStrictEqual(TOOL_PERMISSIONS.sampling, ["filesystem:write"]);
	});

	it("process requires both filesystem:exec and process:spawn", async () => {
		const { TOOL_PERMISSIONS } = await import("../../src/tools/index.js");
		assert.deepStrictEqual(TOOL_PERMISSIONS.process, ["filesystem:exec", "process:spawn"]);
	});

	it("all tools have permission arrays", async () => {
		const { TOOL_PERMISSIONS } = await import("../../src/tools/index.js");
		for (const [name, perms] of Object.entries(TOOL_PERMISSIONS)) {
			assert.ok(Array.isArray(perms), `${name} permissions should be an array`);
		}
	});
});

describe("tools - buildToolConfig", () => {
	beforeEach(() => {
		delete process.env.OPENAI_API_KEY;
		delete process.env.OPENROUTER_API_KEY;
		delete process.env.FAL_API_KEY;
		delete process.env.EXA_API_KEY;
		delete process.env.FIRECRAWL_API_KEY;
		delete process.env.TAVILY_API_KEY;
		delete process.env.PARALLEL_API_KEY;
		delete process.env.SEARXNG_URL;
		delete process.env.BING_API_KEY;
		delete process.env.CUSTOM_SEARCH_URL;
	});

	afterEach(() => {
		delete process.env.OPENAI_API_KEY;
		delete process.env.OPENROUTER_API_KEY;
		delete process.env.FAL_API_KEY;
		delete process.env.EXA_API_KEY;
		delete process.env.FIRECRAWL_API_KEY;
		delete process.env.TAVILY_API_KEY;
		delete process.env.PARALLEL_API_KEY;
		delete process.env.SEARXNG_URL;
		delete process.env.BING_API_KEY;
		delete process.env.CUSTOM_SEARCH_URL;
	});

	it("returns clarify + sampling + date + agents with filesystem:read", async () => {
		const { buildToolConfig } = await import("../../src/tools/index.js");
		const tools = await buildToolConfig({
			permissions: ["filesystem:read"],
			maxReadSize: 1024 * 1024,
		});
		const toolNames = tools.map((t) => t.name);
		// filesystem:read enables: clarify, sampling, process (exempt), agents,
		// searchSession, date
		assert.ok(toolNames.includes("clarify"));
		assert.ok(toolNames.includes("sampling"));
		assert.ok(toolNames.includes("process"), "process should register (exempt)");
		assert.ok(toolNames.includes("date"));
		assert.ok(toolNames.includes("agents"));
		assert.ok(toolNames.includes("searchSession"));
	});

	it("returns clarify + filesystem tools when filesystem:read and filesystem:write enabled", async () => {
		const { buildToolConfig } = await import("../../src/tools/index.js");
		const tools = await buildToolConfig({
			permissions: ["filesystem:read", "filesystem:write"],
			maxReadSize: 1024 * 1024,
		});
		const toolNames = tools.map((t) => t.name);
		assert.ok(toolNames.includes("clarify"), "clarify should always register");
		assert.ok(
			toolNames.includes("memory"),
			"memory should register with filesystem:read + filesystem:write",
		);
		assert.ok(
			toolNames.includes("searchSession"),
			"searchSession should register with filesystem:read",
		);
		assert.ok(toolNames.includes("sampling"), "sampling should register (no perms needed)");
		assert.ok(toolNames.includes("process"), "process should register (exempt)");
	});

	it("returns all tier 1 + tier 2 tools when all permissions enabled", async () => {
		const { buildToolConfig } = await import("../../src/tools/index.js");
		const tools = await buildToolConfig({
			permissions: [
				"filesystem:read",
				"filesystem:write",
				"filesystem:exec",
				"process:spawn",
				"network:outbound",
			],
			maxReadSize: 1024 * 1024,
		});
		const toolNames = tools.map((t) => t.name);
		// Tier 1: 6 tools (terminal, process, searchSession, clarify, agents)
		// Tier 2: cronJob, sampling, date (no perms or network:outbound)
		// No API keys: searchWeb/textToSpeech won't register (image registers with filesystem:read)
		assert.ok(toolNames.length >= 9, "All tier 1 + tier 2 tools should register");
		assert.ok(toolNames.includes("process"), "process should register");
		assert.ok(toolNames.includes("cronJob"), "cronJob should register");
	});

	it("returns clarify and searchSession with filesystem:read-only", async () => {
		const { buildToolConfig } = await import("../../src/tools/index.js");
		const tools = await buildToolConfig({
			permissions: ["filesystem:read"],
			maxReadSize: 1024 * 1024,
		});
		const toolNames = tools.map((t) => t.name);
		assert.ok(toolNames.includes("clarify"));
		assert.ok(toolNames.includes("searchSession"));
		// tools requiring write permissions should NOT register
		assert.ok(!toolNames.includes("memory"), "memory should NOT register with only read");
	});

	it("returns searchWeb with no search config (duckduckgo fallback)", async () => {
		const { buildToolConfig } = await import("../../src/tools/index.js");
		const tools = await buildToolConfig({
			permissions: ["filesystem:read", "network:outbound"],
			maxReadSize: 1024 * 1024,
			config: { search: {} },
		});
		const toolNames = tools.map((t) => t.name);
		assert.ok(
			toolNames.includes("searchWeb"),
			"searchWeb should register with duckduckgo fallback",
		);
	});

	it("handles maxReadSize in config", async () => {
		const { buildToolConfig } = await import("../../src/tools/index.js");
		const tools = await buildToolConfig({
			permissions: ["filesystem:read", "filesystem:write", "network:outbound"],
			maxReadSize: 2 * 1024 * 1024,
		});
		const toolNames = tools.map((t) => t.name);
		// filesystem:read + filesystem:write + network:outbound enables: clarify, sampling, process (exempt), agents,
		// searchSession, date, reflectionSessions, docx, pptx, xlsx, pdf, api, graphql, webhook, data, json, yaml
		assert.ok(toolNames.includes("clarify"));
		assert.ok(toolNames.includes("sampling"));
		assert.ok(toolNames.includes("date"));
		assert.ok(toolNames.includes("agents"));
		assert.ok(toolNames.includes("searchSession"));
		assert.ok(toolNames.includes("reflectionSessions"));
		assert.ok(toolNames.includes("docx"));
		assert.ok(toolNames.includes("pptx"));
		assert.ok(toolNames.includes("xlsx"));
		assert.ok(toolNames.includes("pdf"));
		assert.ok(toolNames.includes("api"));
		assert.ok(toolNames.includes("graphql"));
		assert.ok(toolNames.includes("webhook"));
		assert.ok(toolNames.includes("data"));
		assert.ok(toolNames.includes("json"));
		assert.ok(toolNames.includes("yaml"));
	});
});

describe("tools - sampling gating", () => {
	it("registers sampling by default when agent.sampling is absent", async () => {
		const { buildToolConfig } = await import("../../src/tools/index.js");
		const tools = await buildToolConfig({
			permissions: ["filesystem:write"],
			config: {},
		});
		const toolNames = tools.map((t) => t.name);
		assert.ok(toolNames.includes("sampling"), "sampling should register by default");
	});

	it("registers sampling when agent.sampling is true", async () => {
		const { buildToolConfig } = await import("../../src/tools/index.js");
		const tools = await buildToolConfig({
			permissions: ["filesystem:write"],
			config: { agent: { sampling: true } },
		});
		const toolNames = tools.map((t) => t.name);
		assert.ok(toolNames.includes("sampling"), "sampling should register when enabled");
	});

	it("does not register sampling when agent.sampling is false", async () => {
		const { buildToolConfig } = await import("../../src/tools/index.js");
		const tools = await buildToolConfig({
			permissions: ["filesystem:write"],
			config: { agent: { sampling: false } },
		});
		const toolNames = tools.map((t) => t.name);
		assert.ok(!toolNames.includes("sampling"), "sampling should NOT register when disabled");
	});
});

describe("tools - MCP tool classification", () => {
	beforeEach(async () => {
		// Reset the module-level MCP classification registry between tests.
		const { MCP_TOOL_CLASSIFICATIONS } = await import("../../src/tools/index.js");
		for (const key of Object.keys(MCP_TOOL_CLASSIFICATIONS)) {
			delete MCP_TOOL_CLASSIFICATIONS[key];
		}
	});

	it("registerMcpToolClassifications stores agent types per tool name", async () => {
		const { registerMcpToolClassifications, MCP_TOOL_CLASSIFICATIONS } =
			await import("../../src/tools/index.js");
		registerMcpToolClassifications(["docs_search", "docs_read"], ["search", "research"]);
		assert.deepStrictEqual(MCP_TOOL_CLASSIFICATIONS["docs_search"], ["search", "research"]);
		assert.deepStrictEqual(MCP_TOOL_CLASSIFICATIONS["docs_read"], ["search", "research"]);
	});

	it("getToolsForAgentTypes includes MCP tools matching the agent type", async () => {
		const { registerMcpToolClassifications, getToolsForAgentTypes } =
			await import("../../src/tools/index.js");
		registerMcpToolClassifications(["docs_search", "docs_read"], ["search", "research"]);
		const matches = getToolsForAgentTypes(["search"], {});
		assert.ok(matches.includes("docs_search"), "should include MCP tool classified for search");
		assert.ok(matches.includes("docs_read"), "should include MCP tool classified for search");
	});

	it("getToolsForAgentTypes excludes MCP tools not matching the agent type", async () => {
		const { registerMcpToolClassifications, getToolsForAgentTypes } =
			await import("../../src/tools/index.js");
		registerMcpToolClassifications(["docs_search"], ["search"]);
		const matches = getToolsForAgentTypes(["coding"], {});
		assert.ok(
			!matches.includes("docs_search"),
			"should exclude MCP tool not classified for coding",
		);
	});

	it("getToolsForAgentTypes returns empty when no MCP tools registered", async () => {
		const { getToolsForAgentTypes } = await import("../../src/tools/index.js");
		const matches = getToolsForAgentTypes(["search"], {});
		assert.deepStrictEqual(matches, []);
	});
});

describe("tools - decision tool classification", () => {
	it("routes decision to judgment-heavy subagents", async () => {
		const { getToolsForAgentTypes, TOOLS } = await import("../../src/tools/index.js");
		const targetAgents = ["code-review", "security-audit", "debug", "testing", "performance"];
		for (const agent of targetAgents) {
			const matches = getToolsForAgentTypes([agent], TOOLS);
			assert.ok(matches.includes("decision"), `decision should be classified for ${agent}`);
		}
	});

	it("excludes decision from synthesis subagents", async () => {
		const { getToolsForAgentTypes, TOOLS } = await import("../../src/tools/index.js");
		const excludedAgents = ["search", "documentation", "textEditor", "seoAnalyst", "translator"];
		for (const agent of excludedAgents) {
			const matches = getToolsForAgentTypes([agent], TOOLS);
			assert.ok(!matches.includes("decision"), `decision should NOT be classified for ${agent}`);
		}
	});
});

describe("tools - code-review tool classification", () => {
	it("grants process and git to the code-review agent", async () => {
		const { getToolsForAgentTypes, TOOLS } = await import("../../src/tools/index.js");
		const matches = getToolsForAgentTypes(["code-review"], TOOLS);
		assert.ok(matches.includes("process"), "process should be classified for code-review");
		assert.ok(matches.includes("git"), "git should be classified for code-review");
	});
});

describe("tools - buildToolConfig MCP", () => {
	it("is a no-op when no mcp servers are configured", async () => {
		const { buildToolConfig } = await import("../../src/tools/index.js");
		const tools = await buildToolConfig({
			permissions: ["filesystem:read"],
			maxReadSize: 1024 * 1024,
			config: {},
		});
		assert.ok(
			!("mcpAdapters" in tools),
			"should not attach mcpAdapters when no servers configured",
		);
	});

	it("does not crash when mcp config is absent", async () => {
		const { buildToolConfig } = await import("../../src/tools/index.js");
		const tools = await buildToolConfig({
			permissions: ["filesystem:read"],
			maxReadSize: 1024 * 1024,
		});
		assert.ok(Array.isArray(tools), "should return an array even without mcp config");
	});
});

describe("tools - runtimeOptions guard", () => {
	it("every runtimeOptions key has a consumer", async () => {
		const { buildToolConfig, CONSUMED_RUNTIME_OPTION_KEYS } =
			await import("../../src/tools/index.js");
		const tools = await buildToolConfig({
			permissions: ["filesystem:read", "filesystem:write", "network:outbound"],
			config: {
				providers: {
					openai: { credentials: { apiKey: "test" } },
					fal: { credentials: { apiKey: "test" } },
				},
				agent: { decision: { baseUrl: "http://localhost:11434" } },
			},
		});
		const runtimeKeys = tools._runtimeOptionKeys;
		assert.ok(Array.isArray(runtimeKeys), "should expose runtimeOptions keys");
		for (const key of runtimeKeys) {
			assert.ok(
				CONSUMED_RUNTIME_OPTION_KEYS.includes(key),
				`runtimeOptions key "${key}" has no consumer — add it to CONSUMED_RUNTIME_OPTION_KEYS or remove it`,
			);
		}
	});
});
