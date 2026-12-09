import { z } from "zod";
import { isRteLateInjection as _isRteLateInjection, _setRteLateInjection } from "./rte.js";
import {
	ProvidersSchema,
	SearchConfigSchema,
	EmailConfigSchema,
	CalendarConfigSchema,
	AzureProviderConfigSchema,
	BedrockProviderConfigSchema,
} from "./schemas/providers.js";
import { SandboxScopeSchema } from "./schemas/sandbox.js";
import { ApiSchema } from "./schemas/api.js";
import { BrowserSchema } from "./schemas/browser.js";
import { MemorySchema } from "./schemas/memory.js";
import { TelemetrySchema } from "./schemas/telemetry.js";
import { SchedulesSchema } from "./schemas/schedules.js";
import { TuiSchema } from "./schemas/tui.js";
import { AgentSchema } from "./schemas/agent.js";
import { PersistenceSchema } from "./schemas/persistence.js";
import { SkillAgentMapSchema } from "./schemas/skillAgentMap.js";
import { SubAgentsTemperatureSchema } from "./schemas/subAgentsTemperature.js";
import { SubAgentsReasoningSchema } from "./schemas/subAgentsReasoning.js";
import { SummarizationSchema } from "./schemas/summarization.js";
import { LoopDetectionSchema } from "./schemas/loopDetection.js";
import { VectorConfigSchema } from "./schemas/vector.js";
import { ImageSchema } from "./schemas/image.js";
import { SqlConfigSchema } from "./schemas/sql.js";
import { NosqlConfigSchema } from "./schemas/nosql.js";
import { JiraSchema } from "./schemas/jira.js";
import { ConfluenceSchema } from "./schemas/confluence.js";
import { McpSchema } from "./schemas/mcp.js";
import { PoppyConfigSchema } from "./schemas/poppy.js";

// Re-export individual schemas for backward compatibility
export {
	ProvidersSchema,
	SearchConfigSchema,
	EmailConfigSchema,
	SandboxScopeSchema,
	MemorySchema,
	TelemetrySchema,
	SchedulesSchema,
	TuiSchema,
	AgentSchema,
	PersistenceSchema,
	SkillAgentMapSchema,
	VectorConfigSchema,
	SqlConfigSchema,
	NosqlConfigSchema,
	JiraSchema,
	ConfluenceSchema,
	McpSchema,
	AzureProviderConfigSchema,
	BedrockProviderConfigSchema,
	LoopDetectionSchema,
	PoppyConfigSchema,
};

// --- Root config ---

export const ConfigSchema = z.object({
	providers: ProvidersSchema.default({}),
	email: EmailConfigSchema.default({
		provider: { type: "gmail" },
	}),
	calendar: CalendarConfigSchema.default({}),
	sandbox: SandboxScopeSchema.default({}),
	api: ApiSchema.default({}),
	jira: JiraSchema.default({}),
	confluence: ConfluenceSchema.default({}),
	browser: BrowserSchema.default({}),
	search: SearchConfigSchema.default({}),
	memory: MemorySchema.default({}),
	telemetry: TelemetrySchema.default({
		enabled: false,
		exporter: {
			protocol: "console",
			endpoint: "http://localhost:4318",
			timeoutMs: 10000,
		},
		sampling: { ratio: 0.1 },
	}),
	schedules: SchedulesSchema.default({}),
	tui: TuiSchema.default({}),
	agent: AgentSchema.default({}),
	persistence: PersistenceSchema.default({}),
	skillAgentMap: SkillAgentMapSchema,
	appPath: z.string().default(""),
	cwd: z.string().default(""),
	subAgentsTemperature: SubAgentsTemperatureSchema,
	subAgentsReasoning: SubAgentsReasoningSchema,
	summarization: SummarizationSchema.default({}),
	loopDetection: LoopDetectionSchema.default({}),
	vector: VectorConfigSchema.default({}),
	image: ImageSchema.default({}),
	sql: SqlConfigSchema.default({}),
	nosql: NosqlConfigSchema.default({}),
	mcp: McpSchema,
	poppy: PoppyConfigSchema.default({}),
	rteLateInjection: z.boolean().default(false),
});

// Derive defaults from Zod schema — config.yaml is the source of truth,
// this is only used as a validation scaffold for merging.
export const DEFAULT_CONFIG = ConfigSchema.parse({});

/**
 * Get the temperature for a specific sub-agent.
 * @param {string} agentName - The agent name (e.g., "coding", "code-review")
 * @returns {number | undefined} The temperature value, or undefined if not configured
 */
export function getSubAgentTemperature(agentName) {
	if (!agentName || typeof agentName !== "string") {
		return undefined;
	}
	// Read from the module-level resolved config set by loader.js,
	// falling back to DEFAULT_CONFIG if not yet loaded.
	const resolved = getResolvedConfig?.() ?? DEFAULT_CONFIG;
	return resolved.subAgentsTemperature?.[agentName];
}

/**
 * Get the reasoning effort for a specific sub-agent.
 * @param {string} agentName - The agent name (e.g., "coding", "code-review")
 * @returns {"low" | "medium" | "high" | undefined} The reasoning effort, or
 *   undefined if not configured
 */
export function getSubAgentReasoning(agentName) {
	if (!agentName || typeof agentName !== "string") {
		return undefined;
	}
	// Read from the module-level resolved config set by loader.js,
	// falling back to DEFAULT_CONFIG if not yet loaded.
	const resolved = getResolvedConfig?.() ?? DEFAULT_CONFIG;
	return resolved.subAgentsReasoning?.[agentName];
}

/**
 * Whether the harness is running in RTE late-injection mode, where it must not
 * enforce required headers or config values for provider authorization and
 * defers all auth decoration to the runtime environment (RTE).
 * Delegates to `rte.js` — the single source of truth shared with the schema
 * credential gate — so the gate and the runtime never disagree.
 * @returns {boolean} True when `rteLateInjection` is enabled
 */
export function isRteLateInjection() {
	return _isRteLateInjection();
}

// Module-level reference to the resolved config, set by loader.js after loadConfig()
let resolvedConfig = null;

/**
 * Normalize the sandbox allowlist so it is robust regardless of the process
 * working directory. Replaces relative `"./"` entries (which resolve against
 * `process.cwd()` and can drift) with the absolute `config.cwd`, so every
 * consumer — path validation, tool allowlists, subagent scopes — sees the
 * project root explicitly.
 * @param {Object} config - The resolved config object (mutated in place)
 */
function normalizeSandboxPaths(config) {
	const sandbox = config?.sandbox;
	const paths = sandbox?.paths;
	const cwd = config?.cwd;
	if (!Array.isArray(paths) || !cwd) return;

	// Drop relative "." / "./" entries; they resolve against process.cwd().
	const filtered = paths.filter((p) => p !== "." && p !== "./");
	// Append the absolute cwd if it isn't already present.
	if (!filtered.includes(cwd)) {
		filtered.push(cwd);
	}
	sandbox.paths = filtered;
}

/**
 * @internal - Called by loader.js to set the resolved config reference
 * @param {Object} config - The resolved config object
 */
export function _setResolvedConfig(config) {
	normalizeSandboxPaths(config);
	resolvedConfig = config;
	// Keep the rte.js module value in sync so the schema gate and the runtime
	// read the same resolved flag (also reset to false when config is null).
	_setRteLateInjection(config?.rteLateInjection === true);
}

/**
 * @internal - Get the current resolved config
 */
function getResolvedConfig() {
	return resolvedConfig;
}
