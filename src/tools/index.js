import { clarify } from "./clarify/index.js";
import { cronJob } from "./cron/index.js";
import { date } from "./date/index.js";
import { agents } from "./agents/index.js";
import { image, imageImpl } from "./image/index.js";
import { memory } from "./memory/index.js";
import { sampling } from "./sampling/index.js";
import { session, sessionImpl } from "./session/index.js";
import { processTool } from "./process/index.js";
import { restrictedProcessTool } from "./restrictedProcess/index.js";
import { skill, skillImpl } from "./skills/index.js";
import { mcp } from "./mcp/index.js";
import { audio, audioImpl } from "./audio/index.js";
import { web } from "./web/index.js";
import { email } from "./email/tools.js";
import { spreadsheet } from "./spreadsheet/index.js";
import { calendar } from "./calendar/index.js";
import { pdfTool } from "./pdf/index.js";
import { docxTool } from "./docx/index.js";
import { xlsxTool } from "./xlsx/index.js";
import { dns } from "./dns/index.js";
import { pptxTool, pptxImpl } from "./pptx/index.js";
import { createApiTool } from "./api/index.js";
import { jira } from "./jira/index.js";
import { confluence } from "./confluence/index.js";
import { slack } from "./slack/tools.js";
import { graphql } from "./graphql/index.js";
import { json } from "./json/index.js";
import { yaml } from "./yaml/index.js";
import { data } from "./data/index.js";
import { webhook } from "./webhook/index.js";
import { code } from "./code/index.js";
import { codeInterpreter } from "./codeInterpreter/index.js";
import { todo } from "./todo/index.js";
import { file } from "./file/index.js";
import { discovery } from "./discovery/index.js";
import { git } from "./git/index.js";
import { archive } from "./archive/index.js";
import { diagram } from "./diagram/index.js";
import { sql } from "./sql/index.js";
import { nosql } from "./nosql/index.js";
import { env } from "./env/index.js";
import { config } from "./config/index.js";
import { decision } from "./decision/index.js";
import { poppy, poppyImpl } from "./poppy/index.js";
import { notify } from "./notify/index.js";
import { tool } from "@langchain/core/tools";
import { MCPAdapter } from "@langchain/mcp-adapters";
import { createAuthProvider } from "./mcp/authProvider.js";
import { logger } from "../shared/logger.js";

/**
 * Maps tool names to required permission scopes.
 * A tool registers only when ALL its required permissions are in the enabled set.
 * Clarify, sampling, and process are exempt (always registered).
 */
export const TOOL_PERMISSIONS = {
	clarify: [],
	cronJob: ["network:outbound"],
	skill: ["filesystem:read"],
	date: [],
	image: ["filesystem:read"],
	memory: ["filesystem:read", "filesystem:write"],
	todo: ["filesystem:read", "filesystem:write"],
	file: ["filesystem:read", "filesystem:write"],
	discovery: ["filesystem:read"],
	git: ["process:spawn"],
	archive: ["filesystem:read", "filesystem:write"],
	diagram: ["filesystem:write"],
	sql: ["network:outbound", "filesystem:read", "filesystem:write"],
	nosql: ["network:outbound", "filesystem:read", "filesystem:write"],
	env: ["env:read"],
	process: ["filesystem:exec", "process:spawn"],
	restrictedProcess: ["filesystem:exec", "process:spawn"],
	sampling: ["filesystem:write"],
	agents: ["filesystem:read"],
	session: ["filesystem:read"],
	audio: ["filesystem:read", "network:outbound"],
	web: ["network:outbound"],
	docx: ["filesystem:read"],
	pptx: ["filesystem:read"],
	xlsx: ["filesystem:read"],
	email: ["network:outbound"],
	spreadsheet: ["filesystem:read", "filesystem:write"],
	calendar: ["network:outbound"],
	pdf: ["filesystem:read", "filesystem:write", "network:outbound"],
	dns: ["network:outbound"],
	api: ["network:outbound"],
	jira: ["network:outbound"],
	confluence: ["network:outbound"],
	slack: ["network:outbound"],
	notify: ["network:outbound"],
	graphql: ["network:outbound"],
	json: ["filesystem:read"],
	yaml: ["filesystem:read"],
	data: ["filesystem:read"],
	webhook: ["filesystem:read", "filesystem:write"],
	code: ["filesystem:read", "filesystem:write"],
	codeInterpreter: ["filesystem:read", "filesystem:write"],
	config: ["filesystem:read"],
	decision: ["network:outbound"],
	poppy: ["network:outbound"],
	mcp: ["network:outbound"],
};

/**
 * Maps tool names to agent type classifications.
 * Each tool can be classified for one or more agent types.
 * @type {Record<string, string[]>}
 */
export const TOOL_CLASSIFICATIONS = {
	clarify: [
		"search",
		"debug",
		"code-review",
		"research",
		"testing",
		"documentation",
		"security-audit",
		"performance",
		"coding",
		"textEditor",
		"seoAnalyst",
		"translator",
	],
	cronJob: ["orchestrator", "security-audit", "performance"],
	skill: [
		"coding",
		"search",
		"debug",
		"code-review",
		"research",
		"testing",
		"documentation",
		"security-audit",
		"performance",
		"textEditor",
		"seoAnalyst",
		"translator",
	],
	date: [
		"search",
		"debug",
		"code-review",
		"research",
		"testing",
		"documentation",
		"security-audit",
		"performance",
		"coding",
		"textEditor",
		"seoAnalyst",
		"translator",
	],
	image: ["search", "research", "coding", "documentation", "debug"],
	memory: [
		"search",
		"debug",
		"code-review",
		"research",
		"testing",
		"documentation",
		"security-audit",
		"performance",
		"coding",
		"textEditor",
		"seoAnalyst",
		"translator",
	],
	todo: [
		"search",
		"debug",
		"code-review",
		"research",
		"testing",
		"documentation",
		"security-audit",
		"performance",
		"coding",
		"textEditor",
		"seoAnalyst",
		"translator",
	],
	file: [
		"search",
		"debug",
		"code-review",
		"research",
		"testing",
		"documentation",
		"security-audit",
		"performance",
		"coding",
		"textEditor",
		"seoAnalyst",
		"translator",
	],
	discovery: [
		"search",
		"research",
		"coding",
		"debug",
		"code-review",
		"security-audit",
		"testing",
		"performance",
		"documentation",
		"textEditor",
		"seoAnalyst",
		"translator",
	],
	process: ["debug", "performance", "coding", "code-review", "testing", "security-audit"],
	restrictedProcess: ["debug", "performance", "coding", "code-review", "testing", "security-audit"],
	git: ["coding", "debug", "code-review", "performance", "testing", "security-audit"],
	archive: ["search", "research", "coding", "documentation", "debug"],
	diagram: ["search", "research", "coding", "documentation", "debug"],
	sql: ["search", "research", "coding", "documentation", "debug"],
	nosql: ["search", "research", "coding", "documentation", "debug"],
	env: [
		"coding",
		"debug",
		"performance",
		"search",
		"code-review",
		"research",
		"testing",
		"documentation",
		"security-audit",
	],
	sampling: ["documentation"],
	agents: ["security-audit", "code-review", "coding"],
	session: ["search", "research", "orchestrator"],
	audio: ["documentation", "search", "research", "coding", "debug"],
	web: ["search", "research", "coding", "seoAnalyst"],
	docx: ["search", "research", "coding", "documentation", "debug"],
	pptx: ["search", "research", "coding", "documentation", "debug"],
	xlsx: ["search", "research", "coding", "documentation", "debug"],
	email: ["search", "research", "coding", "documentation", "debug"],
	spreadsheet: ["search", "research", "coding", "documentation", "debug"],
	calendar: ["search", "research", "coding", "documentation", "debug"],
	pdf: ["search", "research", "coding", "documentation", "debug"],
	dns: ["search", "research", "coding", "documentation", "debug"],
	api: ["search", "research", "coding", "documentation", "debug"],
	jira: ["search", "research", "coding", "documentation", "debug"],
	confluence: ["search", "research", "coding", "documentation", "debug"],
	slack: ["search", "research", "coding", "documentation", "debug"],
	notify: ["search", "research", "coding", "documentation", "debug"],
	graphql: ["search", "research", "coding", "documentation", "debug"],
	json: ["search", "research", "coding", "documentation", "debug"],
	yaml: ["search", "research", "coding", "documentation", "debug"],
	data: ["search", "research", "coding", "documentation", "debug"],
	webhook: ["search", "research", "coding", "documentation", "debug"],
	code: [
		"search",
		"research",
		"coding",
		"code-review",
		"debug",
		"security-audit",
		"testing",
		"performance",
		"documentation",
		"seoAnalyst",
	],
	codeInterpreter: [
		"coding",
		"debug",
		"research",
		"code-review",
		"testing",
		"performance",
		"documentation",
		"security-audit",
	],
	config: [
		"coding",
		"debug",
		"performance",
		"search",
		"code-review",
		"research",
		"testing",
		"documentation",
		"security-audit",
	],
	decision: [
		"orchestrator",
		"coding",
		"research",
		"code-review",
		"security-audit",
		"debug",
		"testing",
		"performance",
	],
	poppy: ["orchestrator", "research", "coding", "security-audit"],
	mcp: [
		"orchestrator",
		"coding",
		"debug",
		"code-review",
		"research",
		"search",
		"testing",
		"security-audit",
		"performance",
	],
};

/**
 * Classifications for dynamically-discovered MCP tools, keyed by tool name.
 * Populated at runtime by `buildToolConfig()` from each server's `agents` list.
 * @type {Record<string, string[]>}
 */
export const MCP_TOOL_CLASSIFICATIONS = {};

/**
 * Register the classifications for a set of dynamically-discovered MCP tools.
 * @param {string[]} toolNames - Names of the discovered MCP tools
 * @param {string[]} agentTypes - Agent type classifications for these tools
 */
export function registerMcpToolClassifications(toolNames, agentTypes) {
	for (const name of toolNames) {
		MCP_TOOL_CLASSIFICATIONS[name] = agentTypes;
	}
}

/**
 * Get tools filtered by agent type classification.
 * @param {string[]} agentTypes - Array of agent type classifications (e.g., ["search", "debug"])
 * @param {object} tools - The full tools object from TOOLS
 * @returns {string[]} Array of tool names matching the agent types
 */
export function getToolsForAgentTypes(agentTypes, tools) {
	const toolNames = Object.keys(tools);
	const staticMatches = toolNames.filter((toolName) => {
		const classifications = TOOL_CLASSIFICATIONS[toolName] || [];
		return agentTypes.some((type) => classifications.includes(type));
	});

	// Include dynamically-discovered MCP tools whose classification matches.
	const mcpMatches = Object.keys(MCP_TOOL_CLASSIFICATIONS).filter((toolName) => {
		const classifications = MCP_TOOL_CLASSIFICATIONS[toolName] || [];
		return agentTypes.some((type) => classifications.includes(type));
	});

	return [...staticMatches, ...mcpMatches];
}

/**
 * Tools available to the orchestrator.
 * These are general-purpose tools for communication, context management, and lookup.
 * Domain-specific tools are delegated to subagents.
 * @type {string[]}
 */
export const ORCHESTRATOR_TOOLS = [
	"agents",
	"archive",
	"clarify",
	"code",
	"confluence",
	"cronJob",
	"date",
	"decision",
	"diagram",
	"discovery",
	"env",
	"file",
	"config",
	"git",
	"jira",
	"slack",
	"memory",
	"mcp",
	"process",
	"restrictedProcess",
	"poppy",
	"notify",
	"image",
	"sampling",
	"session",
	"skill",
	"sql",
	"nosql",
	"todo",
	"web",
];

// Tool instances keyed by tool name
export const TOOLS = {
	clarify,
	cronJob,
	skill,
	date,
	image,
	memory,
	todo,
	file,
	discovery,
	git,
	archive,
	diagram,
	sql,
	nosql,
	env,
	process: processTool,
	restrictedProcess: restrictedProcessTool,
	poppy,
	sampling,
	agents,
	session,
	audio,
	web,
	docx: docxTool,
	pptx: pptxTool,
	xlsx: xlsxTool,
	email,
	spreadsheet,
	calendar,
	pdf: pdfTool,
	dns,
	api: createApiTool,
	jira,
	confluence,
	slack,
	notify,
	graphql,
	json,
	yaml,
	data,
	webhook,
	code,
	codeInterpreter,
	config,
	decision,
};

/**
 * Build an array of LangChain tools gated by sandbox permissions and API keys.
 * Each tool is created with runtime options captured in a closure, ensuring
 * the impl function receives them as its second argument on every invocation.
 * @param {object} options - Build configuration
 * @param {string[]} options.permissions - Enabled sandbox permissions from config
 * @param {string[]} options.allowedPaths - Sandbox-allowed paths
 * @param {object} [options.registry] - SkillRegistry instance for skill creation
 * @param {string} [options.sessionsDir] - Path to sessions directory
 * @param {string} [options.contextDir] - Directory for memory entries
 * @param {object} [options.checkpointer] - LangGraph checkpointer instance for the session state action
 * @param {object} [options.config] - Resolved config object from loadConfig()
 * @param {object} [options.config.providers] - Provider configs (openai, openrouter, fal)
 * @param {object} [options.config.search] - Search backend configs
 * @returns {Promise<object[]>} Array of LangChain Tool instances
 */

/**
 * Runtime option keys that `buildToolConfig` legitimately carries in
 * `runtimeOptions` — either consumed during tool registration (the resolved
 * provider API keys and decision config) or passed through as runtime
 * plumbing. A config-derived key extracted into `runtimeOptions` but absent
 * from this list is dead: it is built and then dropped. The guard test
 * (`tests/unit/tool_index.test.js`) fails CI if a `runtimeOptions` key is
 * added without a corresponding entry here.
 */
export const CONSUMED_RUNTIME_OPTION_KEYS = [
	"allowedPaths",
	"registry",
	"sessionsDir",
	"contextDir",
	"checkpointer",
	"openaiApiKey",
	"falApiKey",
	"samplingEnabled",
	"poppyKeyDir",
	"poppyConfig",
];

/**
 * Build the tool configuration object from resolved options.
 * @param {object} options - Options including permissions, allowedPaths, registry, sessionsDir, contextDir, and config
 * @returns {Promise<object>} The assembled tool configuration
 */
export async function buildToolConfig(options) {
	const {
		permissions = [],
		allowedPaths = [],
		registry,
		sessionsDir = "memory/sessions/",
		contextDir = "memory/context/",
		checkpointer,
		config,
	} = options;

	// Extract resolved API keys from config fallback
	const providers = config?.providers || {};
	const providersOpenAI = providers?.openai || {};
	const providersFal = providers?.fal || {};
	const credentials = providersOpenAI?.credentials || {};
	const falCredentials = providersFal?.credentials || {};

	const enabledSet = new Set(permissions);
	const tools = [];
	const runtimeOptions = {
		allowedPaths,
		registry,
		sessionsDir,
		contextDir,
		// LangGraph checkpointer for the session state action
		checkpointer,
		// Resolved provider API keys from config (env var resolved values)
		openaiApiKey: credentials?.apiKey,
		falApiKey: falCredentials?.apiKey,
		// Resolved sampling enable flag from config.agent.sampling
		samplingEnabled: config?.agent?.sampling !== false,
		// Directory for persisted Poppy signing keys (from config.memory.toolsDir)
		poppyKeyDir: config?.memory?.toolsDir,
		// Resolved Poppy CIMD config (from config.poppy) for the identity action
		poppyConfig: config?.poppy,
	};

	let mcpAdapters = [];
	let mcpProviders = {};

	for (const [toolName, requiredPerms] of Object.entries(TOOL_PERMISSIONS)) {
		const hasAllPerms = requiredPerms.every((perm) => enabledSet.has(perm));

		switch (toolName) {
			case "clarify": {
				tools.push(TOOLS[toolName]);
				continue;
			}
			case "process":
			case "restrictedProcess": {
				// Load exactly one process tool: restrictedProcess (sandboxed) when
				// sandbox.restrictedProcess is true (default), else process (unrestricted).
				// They are never both loaded — the harness has no choice at runtime.
				const useRestricted = config?.sandbox?.restrictedProcess !== false;
				if (toolName === "restrictedProcess" && useRestricted) {
					tools.push(TOOLS[toolName]);
				} else if (toolName === "process" && !useRestricted) {
					tools.push(TOOLS[toolName]);
				}
				continue;
			}

			case "sampling": {
				if (!runtimeOptions.samplingEnabled) continue;
				tools.push(TOOLS[toolName]);
				continue;
			}

			case "agents":
			case "date":
			case "cronJob":
			case "git":
			case "archive":
			case "diagram":
			case "sql":
			case "nosql":
			case "file":
			case "env": {
				if (!hasAllPerms) continue;
				tools.push(TOOLS[toolName]);
				continue;
			}

			case "web": {
				if (!hasAllPerms) continue;
				// DuckDuckGo is the always-available keyless fallback engine,
				// so the search action is always registered.
				tools.push(TOOLS[toolName]);
				continue;
			}

			case "image": {
				if (!hasAllPerms) continue;
				// The `image` tool registers with only `filesystem:read` so the
				// local actions (read/resize/metadata/convert) are available in
				// read-only sandboxes. The `generate` action additionally needs
				// `network:outbound` and the FAL API key; gate it at runtime by
				// injecting the resolved key and permission flag into the tool's
				// options so the impl can reject `generate` when either is absent.
				const imageTool = tool(
					(input, options = {}) =>
						imageImpl(input, {
							...options,
							falApiKey: runtimeOptions.falApiKey,
							networkOutbound: enabledSet.has("network:outbound"),
						}),
					{ name: "image", description: TOOLS.image.description, schema: TOOLS.image.schema },
				);
				tools.push(imageTool);
				continue;
			}

			case "pptx": {
				if (!hasAllPerms) continue;
				// The `pptx` tool registers with only `filesystem:read` so the
				// `read` action is available in read-only sandboxes. The `create`
				// action additionally needs `filesystem:write`; gate it at runtime
				// by injecting the permission flag into the tool's options so the
				// impl can reject `create` when it is absent.
				const pptxToolInstance = tool(
					(input, options = {}) =>
						pptxImpl(input, {
							...options,
							filesystemWrite: enabledSet.has("filesystem:write"),
						}),
					{ name: "pptx", description: TOOLS.pptx.description, schema: TOOLS.pptx.schema },
				);
				tools.push(pptxToolInstance);
				continue;
			}

			case "poppy": {
				if (!hasAllPerms) continue;
				// Inject the key directory so the `identity` action can persist
				// and load private signing keys server-side. The key material is
				// never exposed to the model.
				const poppyTool = tool(
					(input, options = {}) =>
						poppyImpl(input, {
							...options,
							keyDir: runtimeOptions.poppyKeyDir,
							poppyConfig: runtimeOptions.poppyConfig,
						}),
					{ name: "poppy", description: TOOLS.poppy.description, schema: TOOLS.poppy.schema },
				);
				tools.push(poppyTool);
				continue;
			}

			case "audio": {
				if (!hasAllPerms) continue;
				// The `speak` action needs the OpenAI key; inject the resolved key
				// and the permission flag so the impl can reject `speak` when the
				// key is absent, mirroring how `textToSpeech` was gated.
				const audioTool = tool(
					(input, options = {}) =>
						audioImpl(input, {
							...options,
							openaiApiKey: runtimeOptions.openaiApiKey,
						}),
					{ name: "audio", description: TOOLS.audio.description, schema: TOOLS.audio.schema },
				);
				tools.push(audioTool);
				continue;
			}

			case "decision": {
				if (!hasAllPerms || !config?.agent?.decision?.baseUrl) continue;
				tools.push(TOOLS.decision);
				continue;
			}

			case "api": {
				if (!hasAllPerms) continue;
				// Allowlist, rate limit and credential profiles come from server-side
				// config; the model only references a credential by name. The sandbox
				// path allowlist is threaded for download/file path validation.
				tools.push(createApiTool(config?.api, { allowedPaths: runtimeOptions.allowedPaths }));
				continue;
			}

			case "jira": {
				if (!hasAllPerms || config?.jira?.enabled === false) continue;
				tools.push(TOOLS.jira);
				continue;
			}

			case "confluence": {
				if (!hasAllPerms || config?.confluence?.enabled === false) continue;
				tools.push(TOOLS.confluence);
				continue;
			}

			case "slack": {
				if (!hasAllPerms || config?.slack?.enabled === false) continue;
				tools.push(TOOLS.slack);
				continue;
			}

			case "notify": {
				if (!hasAllPerms || config?.notify?.enabled !== true) continue;
				tools.push(TOOLS.notify);
				continue;
			}

			case "graphql":
			case "json":
			case "yaml":
			case "data":
			case "webhook": {
				if (!hasAllPerms) continue;
				tools.push(TOOLS[toolName]);
				continue;
			}

			case "skill": {
				if (!hasAllPerms) continue;
				// Inject the SkillRegistry into the tool's runtime options so the
				// impl can look up skills and read their bodies on demand. The
				// `create` action additionally needs `filesystem:write`; gate it at
				// runtime by injecting the permission flag so the impl can reject
				// `create` when it is absent.
				const skillTool = tool(
					(input, options = {}) =>
						skillImpl(input, {
							...options,
							registry: runtimeOptions.registry,
							filesystemWrite: enabledSet.has("filesystem:write"),
						}),
					{ name: "skill", description: TOOLS.skill.description, schema: TOOLS.skill.schema },
				);
				tools.push(skillTool);
				continue;
			}

			case "session": {
				if (!hasAllPerms) continue;
				// Inject the checkpointer and the current thread_id so the `state`
				// action can read the persisted message history and effective
				// context window from the checkpointer. The thread_id comes from
				// the runnable config at invocation time.
				const sessionTool = tool(
					(input, runnableConfig) =>
						sessionImpl(input, {
							...options,
							checkpointer: runtimeOptions.checkpointer,
							threadId: runnableConfig?.configurable?.thread_id,
						}),
					{ name: "session", description: TOOLS.session.description, schema: TOOLS.session.schema },
				);
				tools.push(sessionTool);
				continue;
			}

			case "mcp": {
				if (!hasAllPerms) continue;
				tools.push(mcp({ mcpConfig: config?.mcp, mcpAdapters, mcpProviders }));
				continue;
			}

			default: {
				if (requiredPerms.length > 0 && !hasAllPerms) continue;
				tools.push(TOOLS[toolName]);
			}
		}
	}

	// Discover and register MCP server tools. MCP tools are dynamic (discovered
	// at runtime), so they are appended to the tool list rather than added to
	// the static TOOLS map. One MCPAdapter is created per configured server so
	// each server authenticates and discovers independently — a failure on one
	// server does not block the others. The adapters stay open for the agent's
	// lifetime and are attached to the returned array so the caller can close
	// them on shutdown.
	const mcpServers = config?.mcp || {};
	if (Object.keys(mcpServers).length > 0) {
		for (const [serverName, serverConfig] of Object.entries(mcpServers)) {
			try {
				// The adapter's config schema is strict and rejects madz-specific
				// fields (e.g. `agents`). Strip those before constructing the
				// adapter, keeping only the transport connection params.
				const { agents: _agents, ...connection } = serverConfig;
				// Construct the built-in OAuth client provider from the typed
				// `authProvider` config so an OAuth2-protected remote MCP server
				// can be configured without hand-writing a provider object. The
				// MCP server URL is passed through so the provider can discover
				// metadata from it.
				if (connection.authProvider) {
					connection.authProvider = await createAuthProvider(connection.authProvider, {
						serverUrl: connection.url,
						serverName,
					});
					// Collect the constructed provider instance keyed by server
					// name so the `mcp` tool's `auth` action can access it.
					mcpProviders[serverName] = connection.authProvider;
				}

				const adapter = new MCPAdapter({
					servers: { [serverName]: connection },
					// Surface connection/auth failures instead of silently skipping the
					// server. The SDK's transport already refreshes an expired token on
					// a 401 (via the OAuth provider) before this fires; this only runs
					// when that refresh ultimately fails, so log it rather than swallow
					// it and report zero tools with no diagnostic.
					onConnectionError: ({ serverName: name, error }) => {
						logger.warn(
							{ server: name, error: error.message },
							`[mcp] Failed to connect to MCP server "${name}": ${error.message}`,
						);
					},
				});
				mcpAdapters.push(adapter);

				const mcpTools = await adapter.listTools();
				for (const mcpTool of mcpTools) {
					tools.push(mcpTool);
				}

				// Classify each server's tools by its `agents` list (default:
				// orchestrator only). The adapter prefixes tool names with the
				// server name, so we derive the server from the tool name prefix.
				const agentTypes = serverConfig.agents?.length > 0 ? serverConfig.agents : ["orchestrator"];
				registerMcpToolClassifications(
					mcpTools.map((t) => t.name),
					agentTypes,
				);

				logger.info(
					{ server: serverName, tools: mcpTools.length },
					`[mcp] Registered ${mcpTools.length} MCP tools from server "${serverName}"`,
				);
			} catch (err) {
				logger.warn(
					{ server: serverName, error: err.message },
					`[mcp] MCP tool discovery failed for server "${serverName}": ${err.message}`,
				);
			}
		}
	}

	// Attach the MCP adapters to the returned array so the caller can close
	// them on shutdown. The array remains iterable for existing callers.
	if (mcpAdapters.length > 0) {
		tools.mcpAdapters = mcpAdapters;
	}

	// Expose the runtimeOptions keys so the guard test can assert every key is
	// consumed (see CONSUMED_RUNTIME_OPTION_KEYS). Attached as a non-enumerable
	// property so it does not affect array iteration.
	Object.defineProperty(tools, "_runtimeOptionKeys", {
		value: Object.keys(runtimeOptions),
		enumerable: false,
	});

	return tools;
}
