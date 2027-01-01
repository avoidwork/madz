import {
	createDeepAgent,
	createSummarizationMiddleware,
	CompositeBackend,
	StoreBackend,
	registerHarnessProfile,
	createHarnessProfile,
} from "deepagents";
import { join, resolve } from "node:path";
import { InMemoryStore } from "@langchain/langgraph-checkpoint";
import { StateSchema, MessagesValue } from "@langchain/langgraph";
import { RemoveMessage } from "@langchain/core/messages";
import {
	modelCallLimitMiddleware,
	toolCallLimitMiddleware,
	modelRetryMiddleware,
	toolRetryMiddleware,
	piiMiddleware,
	ToolStrategy,
	ProviderStrategy,
} from "langchain";
import { isSerializableSchema } from "@langchain/core/utils/standard_schema";
import { isInteropZodObject } from "@langchain/core/utils/types";
import { isCancelledTool } from "../shared/cancelledToolMessage.js";
import { loadConfig } from "../config/loader.js";
import { loadSystemPrompt } from "../memory/prompts.js";
import { SkillRegistry } from "../skills/registry.js";
import { createInstrumentedChatModel, resolveCopilotModel } from "../provider/openai.js";
import { getModelContextLength } from "../provider/modelInfo.js";
import { getActiveProviderConfig, getActiveProviderName } from "../provider/index.js";
import { createTokenBudgetMiddleware } from "../provider/tokenBudgetMiddleware.js";
import { createCopilotRetryMiddleware } from "../provider/copilotRetryMiddleware.js";
import {
	createModelFallbackMiddleware,
	shouldFallback,
} from "../provider/modelFallbackMiddleware.js";
import { createContextCalibrationMiddleware } from "../provider/contextCalibration.js";
import { createEvictionAwareFilesystemMiddleware } from "./evictionCeiling.js";
import { loadCustomBackends } from "./backendRegistry.js";
import { createSkillsMiddleware } from "./skillsMiddleware.js";
import { createDynamicSystemPromptMiddleware } from "./dynamicSystemPromptMiddleware.js";
import {
	buildToolConfig,
	getToolsForAgentTypes,
	MCP_TOOL_CLASSIFICATIONS,
	ORCHESTRATOR_TOOLS,
	TOOLS,
} from "../tools/index.js";
import { createEmailProvider, validateProviderConfig } from "../tools/email/index.js";
import { createCoreBackend } from "./coreBackend.js";
import { createContextBackend } from "./contextBackend.js";
import { createPersistentStore, createNamespaceFactory } from "./storeBackend.js";
import { createPolicyHookRunner, withPolicyHooks } from "./policyHooks.js";
import { getAllAgents } from "./agentDefinitions.js";
import { loadCompiledGraphs, createCompiledSubagentDefinitions } from "./compiledGraphs.js";
import { buildHitlMiddleware } from "./hitlMiddleware.js";
import { createWebhookNotifyMiddleware } from "./webhookNotifyMiddleware.js";
import { validateWebhookEndpoints } from "../sandbox/webhookDelivery.js";
import { logger } from "../shared/logger.js";
import { createCodeInterpreterMiddleware } from "@langchain/quickjs";
import {
	buildInterpreterSubagentOptions,
	createInterpreterAllowlistMiddleware,
} from "./interpreterSubagents.js";
import { resolveSandboxBackend } from "../sandbox/providers/index.js";
import { compactMessages, compactRequest } from "./compaction.js";
import { getEffectiveMessages } from "./effectiveMessages.js";
import { createTurnTransformer } from "../stream/transformers/index.js";
import { z } from "zod";

/**
 * Cached number of recent messages kept verbatim after compaction. Read once
 * from `loadConfig().summarization.keepMessages` so `compactAgentContext` does
 * not re-load the config on every invocation. `loadConfig()` is itself cached,
 * so this mirrors the same value without the per-call lookup.
 * @type {number}
 */
const KEEP_MESSAGES = loadConfig().summarization?.keepMessages;

/**
 * Custom description for the `task` tool, applied via the harness profile's
 * `toolDescriptionOverrides`. The `{available_agents}` placeholder is replaced
 * by deepagents with the list of available subagents. This reserves subagents
 * for substantial, independent work rather than routine delegation, matching
 * deepagents 1.18.0's selective-delegation profiles (#1132).
 * @type {string}
 */
export const TASK_TOOL_DESCRIPTION = `Launch an ephemeral subagent to handle a well-scoped task.

Available agent types and the tools they have access to:
{available_agents}

Specify subagent_type to select the agent. Usage notes:
- Select an agent according to its description and the user's explicit requirements.
- Launch multiple agents concurrently when their tasks are independent and their write scopes do not conflict, using a single message with multiple tool calls.
- Each invocation is stateless by default: the agent sees only the prompt you give it and returns a single final report. Put sufficient context in the prompt — unless an agent type below says it inherits your conversation instead. State a bounded deliverable, relevant constraints, and the expected result.
- The agent's report is not shown to the user; relay a summary yourself.
- Tell the agent whether to create content, analyze, or only research, since it can't necessarily see the user's intent unless it inherits your conversation, as noted per agent type below.
- If an agent's description says to use it proactively, do so without waiting to be asked.
- Reserve subagents for substantial, independent work with their own deliverable. Do not delegate reviews, audits, re-derivations, or verification of work you are doing or have done; check it yourself with direct tools. Prefer direct tools for searches, reading code, small edits, and tightly coupled next steps.`;

/**
 * Schema for the per-run runtime context (issue #2849). Passed to
 * `createDeepAgent` as `contextSchema`: the SDK validates the context at
 * invocation time and propagates it to subagents; tools read the validated
 * values from `runtime.context`. All fields are optional and only
 * non-sensitive metadata belongs here — never secrets. Unknown fields are
 * stripped by Zod's default object behavior (strict allowlist semantics).
 * @type {import("zod").ZodObject}
 */
export const contextSchema = z.object({
	userId: z.string().optional(),
	sessionId: z.string().optional(),
	featureFlags: z.record(z.string(), z.boolean()).optional(),
	model: z.string().optional(),
	cwd: z.string().optional(),
});

/**
 * Build the model-config overrides for a subagent from its per-agent
 * temperature and reasoning-effort settings. Returns an empty object when
 * neither is configured, so callers can skip creating a per-agent model.
 * @param {number | undefined} temperature - Per-agent temperature, or undefined
 * @param {"low" | "medium" | "high" | undefined} reasoning - Per-agent reasoning effort, or undefined
 * @returns {Object} Overrides to merge onto the active provider config
 */
export function buildSubAgentModelOverrides(temperature, reasoning) {
	const overrides = {};
	if (temperature !== undefined) {
		overrides.temperature = temperature;
	}
	if (reasoning !== undefined) {
		overrides.reasoning = { effort: reasoning };
	}
	return overrides;
}

/**
 * Validate a subagent's `responseFormat` before it is attached to the
 * definition. Accepts langchain strategy instances (`ToolStrategy`,
 * `ProviderStrategy`), Zod object schemas, Standard Schemas, and plain
 * JSON-schema objects — anything langchain's `transformResponseFormat` can
 * consume. Anything else throws, so misconfiguration surfaces at
 * definition-build time (orchestrator startup) instead of silently
 * degrading to untyped free-text results (#2846).
 * @param {string} agentName - Name of the agent whose format is validated
 * @param {Object} responseFormat - The response format to validate
 * @returns {Object} The validated response format, unchanged
 * @throws {Error} When the format is not a valid structured-output schema
 */
export function validateResponseFormat(agentName, responseFormat) {
	// A TypedToolStrategy is an array of ToolStrategy instances (langchain's
	// `toolStrategy()` returns one), so check array elements as well.
	const isStrategy = (value) =>
		value instanceof ToolStrategy ||
		value instanceof ProviderStrategy ||
		(Array.isArray(value) &&
			value.length > 0 &&
			value.every((item) => item instanceof ToolStrategy || item instanceof ProviderStrategy));

	if (
		isStrategy(responseFormat) ||
		isInteropZodObject(responseFormat) ||
		isSerializableSchema(responseFormat) ||
		(typeof responseFormat === "object" &&
			responseFormat !== null &&
			!Array.isArray(responseFormat) &&
			"properties" in responseFormat)
	) {
		return responseFormat;
	}
	throw new Error(
		`Invalid responseFormat for subagent "${agentName}": expected a Zod schema, Standard Schema, JSON schema object, or langchain ToolStrategy/ProviderStrategy`,
	);
}

/**
 * Create subagent definitions with filtered tools and agent-specific skills.
 * @param {Object[]} allTools - Array of built tool instances
 * @param {Object} model - Chat model instance (orchestrator model)
 * @param {SkillRegistry} skillRegistry - Skill registry instance
 * @param {Object} config - Resolved config object
 * @param {Object} [backend] - Backend shared with the agent, used by each
 *   subagent's filesystem middleware. Defaults to the library's StateBackend
 *   when omitted.
 * @param {string[]} [sources] - Skill source paths, used to build the skills
 *   middleware's locations section. When non-empty, each subagent definition
 *   also carries the skills middleware directing it to the `skill` tool.
 * @returns {Promise<Object[]>} Array of subagent definitions
 */
export async function createSubagentDefinitions(
	allTools,
	model,
	skillRegistry,
	config,
	backend,
	sources = [],
	permissions = [],
) {
	const allAgents = await getAllAgents();
	const providerConfig = getActiveProviderConfig(config);
	// Build a Map keyed by tool name once so per-agent tool lookups are O(1)
	// instead of O(n*m) via `allTools.find()`.
	const toolMap = new Map(allTools.map((tool) => [tool.name, tool]));

	return allAgents.map((agentDef) => {
		const filteredToolNames = getToolsForAgentTypes([agentDef.name], TOOLS);
		// Map tool names back to actual tool instances — SubAgent.specs
		// require StructuredTool[], not string names.
		const filteredTools = filteredToolNames.map((name) => toolMap.get(name)).filter(Boolean);

		// Get skills specific to this agent (metadata.agent === agentName)
		const agentSkills = skillRegistry.getSkillPathsForAgent(agentDef.name);

		// Determine per-agent temperature and reasoning effort from config
		const agentTemp = config.subAgentsTemperature?.[agentDef.name];
		const agentReasoning = config.subAgentsReasoning?.[agentDef.name];
		const overrides = buildSubAgentModelOverrides(agentTemp, agentReasoning);

		// Create a per-agent model instance when a specific temperature or
		// reasoning effort is configured. Overrides are merged onto the active
		// provider config so the model keeps its base URL, credentials, and
		// rate limits while applying the per-agent tuning.
		let agentModel = model;
		if (Object.keys(overrides).length > 0) {
			agentModel = createInstrumentedChatModel(
				{
					...providerConfig,
					...overrides,
				},
				{ memoryDir: resolve(config.cwd ?? ".", config.memory?.directory || "memory/") },
			);
		}

		// Surface the tool list in the description so the orchestrator can see
		// which tools each subagent carries (deepagents renders this via
		// describeSubagentForTool() as `- <name>: <description>`).
		const toolList = filteredToolNames.length > 0 ? ` Tools: ${filteredToolNames.join(", ")}` : "";

		const definition = {
			...agentDef,
			description: `${agentDef.description}${toolList}`,
			model: agentModel,
			tools: filteredTools,
			// deepagents does NOT propagate the orchestrator's custom middleware to
			// inline subagents — `buildSubagentMiddleware` merges only each spec's own
			// `middleware` (parent custom middleware reaches just the auto-injected
			// `general-purpose` subagent). Without this, every configured subagent
			// keeps deepagents' 20,000-token eviction default and destroys
			// `image` tool results before the model can see them.
			// A fresh instance per subagent mirrors the library's own per-subagent
			// `createSubagentDefaultMiddleware`.
			middleware: [
				createEvictionAwareFilesystemMiddleware({ backend, model: agentModel }),
				// Direct the subagent to the `skill` tool instead of falling back
				// to reading SKILL.md from disk. The subagent's own `filteredTools`
				// is the tools resolver so `include_tools` disclosure works
				// per-subagent. Only injected when skills are configured.
				...(sources.length > 0
					? [
							createSkillsMiddleware({
								registry: skillRegistry,
								sources,
								tools: filteredTools,
								permissions,
							}),
						]
					: []),
				// Per-subagent fallback chain override (#2864). deepagents does
				// not propagate the orchestrator's middleware to inline subagents,
				// so an override attaches a fresh fallback middleware to this
				// subagent's own stack. An explicit empty list disables fallback
				// for this subagent; an absent key inherits the global chain.
				...buildSubagentFallbackMiddleware(config.subAgentsFallbackModels?.[agentDef.name], config),
			],
		};

		// Per-subagent interrupt policy (#2873). Resolution order: the
		// `subAgentsInterruptOn` config override wins over the definition's
		// own `interruptOn` field; when neither exists the key is omitted so
		// the deepagents SDK's `agentParams.interruptOn ?? defaultInterruptOn`
		// resolution inherits the orchestrator's configuration. An explicit
		// empty object disables interrupts for this subagent. Tool names are
		// validated against the subagent's filtered tool set at build time so
		// dead config fails fast instead of silently never interrupting.
		const interruptOverride = config.subAgentsInterruptOn?.[agentDef.name];
		const resolvedInterruptOn = interruptOverride ?? agentDef.interruptOn;
		if (resolvedInterruptOn !== undefined) {
			validateInterruptToolNames(agentDef.name, resolvedInterruptOn, filteredToolNames);
			definition.interruptOn = resolvedInterruptOn;
		}

		// Attach skills array only if this agent has coding-specific skills
		if (agentSkills.length > 0) {
			definition.skills = agentSkills;
		}

		// Validate and pass through the structured-output response format so the
		// compiled subagent returns schema-validated typed results. Invalid
		// schemas throw here (definition-build time) rather than silently
		// degrading to free text. The `...agentDef` spread already carries the
		// key when present; validation runs unconditionally so a malformed
		// value can never reach the orchestrator.
		if (agentDef.responseFormat !== undefined) {
			definition.responseFormat = validateResponseFormat(agentDef.name, agentDef.responseFormat);
		}

		// Gate fork mode on the global agent.subagentForkMode flag (#2848). When
		// the flag is off (default), strip `mode` so the SDK's isolated default
		// applies and prompt-cache prefixes are preserved; when on, fork-capable
		// definitions keep `mode: "fork"` and inherit the parent's compacted
		// conversation history. Gating here keeps AGENT_CONFIGS declarative.
		if (config.agent?.subagentForkMode !== true) {
			delete definition.mode;
		}

		return definition;
	});
}

/**
 * Validate a subagent's resolved interrupt policy against its tool set.
 *
 * Every tool name in the policy must be among the subagent's filtered tools.
 * An unknown name throws a descriptive error identifying the subagent and the
 * offending tool, so dead interrupt config fails fast at definition-build time
 * rather than silently never interrupting. Validation is skipped when the
 * subagent carries no tools (there is nothing to gate, and definitions built
 * with an empty tool set — as in the fallback tests — are unaffected).
 *
 * @param {string} agentName - The subagent name (for error messages)
 * @param {Object} interruptOn - The resolved interrupt policy (tool name → config)
 * @param {string[]} toolNames - The subagent's filtered tool names
 * @throws {Error} When a policy tool name is not in the subagent's tool set
 */
export function validateInterruptToolNames(agentName, interruptOn, toolNames) {
	if (toolNames.length === 0) return;
	const available = new Set(toolNames);
	for (const toolName of Object.keys(interruptOn)) {
		if (!available.has(toolName)) {
			throw new Error(
				`Invalid interruptOn config for subagent "${agentName}": tool "${toolName}" is not available to this subagent`,
			);
		}
	}
}

/**
 * Build a per-subagent fallback middleware from a `subAgentsFallbackModels`
 * override (#2864).
 *
 * Returns an empty array when the override is absent (the subagent inherits
 * the orchestrator's global chain) or explicitly empty (fallback disabled for
 * this subagent). Otherwise builds a fallback middleware from the override
 * chain using the same factory as the orchestrator-level wiring.
 *
 * @param {string[] | undefined} override - The subagent's fallback chain
 *   override (ordered `provider:model` strings), or undefined when absent
 * @param {Object} config - Resolved config object (for provider lookup)
 * @returns {Object[]} Array with zero or one middleware instance
 */
export function buildSubagentFallbackMiddleware(override, config) {
	if (!Array.isArray(override) || override.length === 0) return [];
	return [
		createModelFallbackMiddleware({
			fallbackModels: override,
			config,
			createModel: createInstrumentedChatModel,
			modelOptions: {
				memoryDir: resolve(config.cwd ?? ".", config.memory?.directory || "memory/"),
			},
			onFallback: (info) => {
				logger.warn(
					{ event: "model.fallback", ...info },
					`[telemetry] Model fallback activated: ${info.from} -> ${info.to}`,
				);
			},
		}),
	];
}

/**
 * Build async subagent definitions from the `subAgentsAsync` config section.
 *
 * Each entry describes a remote Agent Protocol subagent the orchestrator may
 * launch in the background. The deepagents library auto-detects async entries
 * by the presence of `graphId` and auto-wires `createAsyncSubAgentMiddleware`.
 * Async definitions must not carry `tools`/`middleware`/`model` — they are
 * remote and run on their own server.
 *
 * @param {Object} config - Resolved config object
 * @returns {Object[]} Array of async subagent definitions (empty when unconfigured)
 */
export function createAsyncSubagentDefinitions(config) {
	const entries = config?.subAgentsAsync ?? {};
	return Object.entries(entries).map(([name, entry]) => {
		const definition = {
			name,
			description: `Async subagent ${name}`,
			graphId: entry.graphId,
		};
		if (entry.url !== undefined) definition.url = entry.url;
		if (entry.headers !== undefined) definition.headers = entry.headers;
		if (entry.notifyParent !== undefined) definition.notifyParent = entry.notifyParent;
		if (entry.mode !== undefined) definition.mode = entry.mode;
		return definition;
	});
}

/**
 * Determine whether a message contains a vision block (base64 image data).
 *
 * A message is considered vision-bearing when it is either:
 * - An `image` tool ToolMessage whose content JSON has a non-empty `data` field
 *   (the base64-encoded image payload), or
 * - A message whose content array contains an `image_url` content block.
 *
 * @param {Object} message - A LangChain message
 * @returns {boolean} True if the message contains a vision block
 */
export function hasVisionBlock(message) {
	const type = message?._getType?.() ?? message?.type ?? message?.role;

	// An `image` tool ToolMessage whose content JSON has a non-empty `data` field.
	if (type === "tool" && message.name === "image") {
		const content = message.content;
		if (typeof content === "string") {
			try {
				const parsed = JSON.parse(content);
				if (parsed?.ok === true && parsed?.data && parsed.data.length > 0) return true;
			} catch {
				// Not JSON — not a vision block.
			}
		}
	}

	// A message whose content array contains an `image_url` content block.
	if (Array.isArray(message?.content)) {
		return message.content.some((block) => block?.type === "image_url");
	}

	return false;
}

/**
 * Convert a LangChain message to the simplified `{ role, content }` shape used
 * by `sessionState.getConversation()`.
 * @param {Object} message - A LangChain message
 * @returns {{ role: string, content: string }} The simplified message
 */
export function toConversationExchange(message) {
	const type = message?._getType?.() ?? message?.type ?? message?.role;
	let role = type;
	if (type === "human") role = "user";
	else if (type === "ai") role = "assistant";
	else if (type === "tool") role = "tool";
	else if (type === "system") role = "system";

	// Flatten content blocks to a single string so the TUI conversation view
	// does not render `[object Object]` for multimodal parts.
	let content = message?.content;
	if (Array.isArray(content)) {
		content = content
			.map((block) => {
				if (typeof block === "string") return block;
				if (!block || typeof block !== "object") return "";
				switch (block.type) {
					case "text":
						return block.text ?? "";
					case "reasoning":
						return block.reasoning ?? "";
					case "image_url": {
						const iu = block.image_url;
						return typeof iu === "string" ? iu : (iu?.url ?? "");
					}
					case "image":
					case "video":
					case "audio":
					case "file":
						return block.url ?? block.data ?? block.fileId ?? "";
					case "text-plain":
						return block.text ?? "";
					default:
						return JSON.stringify(block);
				}
			})
			.join("");
	} else if (content && typeof content === "object") {
		content = JSON.stringify(content);
	}

	const exchange = { role, content: content ?? "" };
	if (type === "tool" && isCancelledTool(message)) exchange.cancelled = true;
	return exchange;
}

/**
 * Compact the agent's message state by removing messages that contain vision
 * blocks (base64 image data) and trimming the remaining older messages so the
 * context window is compressed.
 *
 * The routine walks the agent's message state (via `agent.getState`), filters
 * out vision-bearing messages, trims the remaining messages to the most recent
 * `keepRecent`, and writes the result back to the checkpointer via
 * `agent.updateState`. Because the `messages` channel uses a reducer that
 * merges by message ID, the update is prefixed with a `RemoveMessage` carrying
 * the `__remove_all__` sentinel so the existing history is fully replaced
 * rather than appended.
 *
 * When a `sessionState` is supplied, the TUI's conversation view is also
 * updated (via `loadConversation`) so the TUI and the model agree on the
 * compacted history.
 *
 * @param {Object} agent - The deepagents orchestrator instance
 * @param {Object} config - LangGraph runnable config (with `thread_id`)
 * @param {Object} [sessionState] - Optional session state manager to sync
 * @param {Object} [options] - Compaction options
 * @param {number} [options.keepRecent=5] - Number of recent messages to retain after trimming
 * @param {Object} [options.backend] - The deepagents backend used for history offload
 * @param {Object} [options.model] - The chat model used to generate the summary
 * @returns {Promise<{ok: boolean, removedVision: number, trimmed: number, remaining: number, error?: string}>}
 *   Result describing what was removed and trimmed
 */
export async function compactAgentContext(agent, config, sessionState, options = {}) {
	const keepRecent = options.keepRecent ?? KEEP_MESSAGES;
	const backend = options.backend;
	const model = options.model;

	let state;
	try {
		state = await agent.getState(config);
	} catch (err) {
		return { ok: false, removedVision: 0, trimmed: 0, remaining: 0, error: err.message };
	}

	// Compact what the model currently sees, not the raw checkpointer history
	// (the summarization middleware leaves `messages` untouched and tracks its
	// cutoff in `_summarizationEvent`).
	const messages = getEffectiveMessages(state?.values);
	if (messages.length === 0) {
		return { ok: true, removedVision: 0, trimmed: 0, remaining: 0 };
	}

	// Summarize everything but the last `keepRecent` messages into one summary
	// message. When the backend/model are unavailable, or summarization fails,
	// fall back to the legacy trim-only behavior.
	let summarized;
	if (model) {
		try {
			const result = await compactMessages({
				messages,
				model,
				backend,
				keep: keepRecent,
				threadId: config?.configurable?.thread_id,
			});
			summarized = result?.messages;
		} catch (err) {
			logger.warn({ error: err.message }, "[compact] summarization failed; falling back to trim");
		}
	}

	// Filter out vision-bearing messages (image tool ToolMessages with base64
	// data and image_url content blocks) from the summarized set.
	const filtered = (summarized || messages).filter((m) => !hasVisionBlock(m));
	const removedVision = (summarized ? summarized.length : messages.length) - filtered.length;

	// When summarization succeeded, the middleware already applied the keep
	// policy (summary + preserved recent messages). Re-trimming here would drop
	// the summary message, so only trim on the fallback path.
	let trimmed = 0;
	let finalMessages = filtered;
	if (!summarized && filtered.length > keepRecent) {
		trimmed = filtered.length - keepRecent;
		finalMessages = filtered.slice(-keepRecent);
	}

	// Replace the checkpointer state with the compacted message set. A leading
	// summary is stored the way the summarization middleware expects it
	// (`_summarizationEvent` with cutoff 0) so the effective window is exactly
	// `finalMessages` and nothing is applied twice. The event channel cannot be
	// cleared, so a previous summary is carried over when one existed.
	const previousEvent = state?.values?._summarizationEvent;
	const isSummary = (m) =>
		m?.additional_kwargs?.madz_summary === true || m === previousEvent?.summaryMessage;
	const hasSummary = finalMessages.length > 0 && isSummary(finalMessages[0]);
	const summaryMessage = hasSummary ? finalMessages[0] : previousEvent?.summaryMessage;
	const rest = hasSummary ? finalMessages.slice(1) : finalMessages;
	try {
		await agent.updateState(
			config,
			{
				messages: [new RemoveMessage({ id: "__remove_all__" }), ...rest],
				...(summaryMessage && {
					_summarizationEvent: {
						cutoffIndex: 0,
						summaryMessage,
						filePath: previousEvent?.filePath ?? null,
					},
				}),
			},
			"model_request",
		);
	} catch (err) {
		return {
			ok: false,
			removedVision,
			trimmed,
			remaining: finalMessages.length,
			error: err.message,
		};
	}

	// Sync the TUI conversation view so it agrees with the compacted model state.
	if (sessionState) {
		sessionState.loadConversation(finalMessages.map(toConversationExchange));
	}

	return { ok: true, removedVision, trimmed, remaining: finalMessages.length };
}

/**
 * Build the transient error resilience middlewares from the
 * `agent.resilience` config section (issue #2844). Returns an empty array
 * when the section is unconfigured (no-op defaults), so the default config
 * registers neither middleware and behavior is unchanged.
 *
 * Model retry uses the same transient-error predicate as the fallback
 * middleware (`shouldFallback`: 408/429/5xx and network errors, never 4xx
 * client errors or aborts) so the two layers agree on what is transient.
 * Tool retry is scoped to the configured tool-name allowlist; an empty
 * allowlist registers nothing (an empty langchain filter would retry ALL
 * tools, which is the opposite of the spec).
 *
 * @param {Object} [resilience] - The `agent.resilience` config section (may be empty)
 * @returns {Object[]} Array of middleware instances (empty when unconfigured)
 */
export function buildResilienceMiddlewares(resilience) {
	const { modelRetry, toolRetry } = resilience ?? {};
	const middlewares = [];

	if (modelRetry && modelRetry.maxRetries > 0) {
		middlewares.push(
			modelRetryMiddleware({
				maxRetries: modelRetry.maxRetries,
				backoffFactor: modelRetry.backoffFactor,
				initialDelayMs: modelRetry.initialDelayMs,
				// Propagate the error after exhaustion so the fallback
				// middleware (registered outside this layer) can act on it.
				onFailure: "error",
				retryOn: shouldFallback,
			}),
		);
	}

	if (toolRetry && toolRetry.maxRetries > 0 && toolRetry.tools?.length > 0) {
		middlewares.push(
			toolRetryMiddleware({
				maxRetries: toolRetry.maxRetries,
				tools: toolRetry.tools,
				onFailure: "error",
				retryOn: shouldFallback,
			}),
		);
	}

	return middlewares;
}

/**
 * Build the call-limit middlewares for runaway protection from the
 * `callLimits` config section. Returns an empty array when no limits are
 * configured (limits are opt-in), so the default config registers neither
 * middleware and behavior is unchanged.
 *
 * Thread-level counting requires state persisted across runs, so `threadLimit`
 * is only passed when a checkpointer is present; run limits always apply.
 * @param {Object} callLimits - The `callLimits` config section (may be empty)
 * @param {Object|null} checkpointer - Optional checkpointer instance
 * @returns {Object[]} Array of middleware instances (empty when unconfigured)
 */
export function buildCallLimitMiddlewares(callLimits, checkpointer) {
	const { modelRunLimit, modelThreadLimit, toolRunLimit, toolThreadLimit } = callLimits ?? {};

	const hasModelLimits = modelRunLimit !== undefined || modelThreadLimit !== undefined;
	const hasToolLimits = toolRunLimit !== undefined || toolThreadLimit !== undefined;
	if (!hasModelLimits && !hasToolLimits) return [];

	const middlewares = [];

	// Thread limits are only meaningful with a checkpointer: thread counts
	// persist in checkpointer state across runs. Without one, only run limits
	// are passed (run protection still applies).
	if (hasModelLimits) {
		middlewares.push(
			modelCallLimitMiddleware({
				runLimit: modelRunLimit,
				...(checkpointer &&
					modelThreadLimit !== undefined && {
						threadLimit: modelThreadLimit,
					}),
			}),
		);
	}
	if (hasToolLimits) {
		// toolCallLimitMiddleware throws when both limits are undefined, so it
		// is only constructed when at least one tool limit is present.
		middlewares.push(
			toolCallLimitMiddleware({
				runLimit: toolRunLimit,
				...(checkpointer &&
					toolThreadLimit !== undefined && {
						threadLimit: toolThreadLimit,
					}),
			}),
		);
	}

	return middlewares;
}

/**
 * Built-in PII detector types shipped by the langchain `piiMiddleware`.
 * A configured detector naming anything else MUST provide a `pattern`
 * (regex string) or it is skipped with a warning.
 * @type {string[]}
 */
const BUILT_IN_PII_TYPES = ["email", "credit_card", "ip", "mac_address", "url"];

/**
 * Build the PII redaction middlewares from the `agent.pii` config section.
 * Returns one `piiMiddleware` per configured detector, each scrubbing user
 * messages and tool results before the model call. When the section is
 * absent or `enabled` is false, returns an empty array and behavior is
 * unchanged. Detectors naming an unknown type without a `pattern` are
 * skipped with a warning — never a crash (the SDK throws at construction
 * for unknown types).
 * @param {{enabled?: boolean, detectors?: Array<{type: string, strategy: string, pattern?: string}>}} [piiConfig] - The `agent.pii` config section
 * @returns {Object[]} Array of middleware instances (empty when unconfigured)
 */
export function buildPiiMiddlewares(piiConfig) {
	if (!piiConfig?.enabled) return [];

	const middlewares = [];
	for (const detector of piiConfig.detectors ?? []) {
		const isBuiltIn = BUILT_IN_PII_TYPES.includes(detector.type);
		if (!isBuiltIn && !detector.pattern) {
			logger.warn(
				{
					piiType: detector.type,
					builtIns: BUILT_IN_PII_TYPES,
				},
				`[pii] Skipping unknown PII detector type "${detector.type}" — ` +
					`provide a "pattern" regex or use one of: ${BUILT_IN_PII_TYPES.join(", ")}`,
			);
			continue;
		}
		middlewares.push(
			piiMiddleware(detector.type, {
				strategy: detector.strategy,
				...(detector.pattern && { detector: detector.pattern }),
				applyToInput: true,
				applyToToolResults: true,
			}),
		);
	}
	return middlewares;
}

/**
 * Create a Deep Agents orchestrator with coding and utility sub-agents.
 * Uses deepagents middleware for filesystem, memory, and skills.
 * @param {import("@langchain/langgraph").BaseCheckpointSaver | null} [checkpointer=null] - Optional checkpointer
 * @returns {Promise<{agent: Object, model: Object}>} The orchestrator agent and its chat model
 */
export async function createDeepAgentsOrchestrator(checkpointer = null) {
	const config = loadConfig();
	let systemPrompt = await loadSystemPrompt();

	// Discover skills from configured scopes
	const skillRegistry = new SkillRegistry();
	await skillRegistry.discover();
	const skillPaths = skillRegistry.getSkillPaths();

	// Create model from config
	const providerName = getActiveProviderName(config);
	const providerConfig = getActiveProviderConfig(config);
	if (!providerName) {
		throw new Error("No enabled provider found: configure and enable a provider in `providers`");
	}
	const memoryDir = resolve(config.appPath || ".", config.memory?.directory || "memory/");
	// For GitHub Copilot, resolve the configured model against the tenant's
	// available models (best-effort; falls back to the configured string).
	if (providerConfig.type === "github-copilot") {
		providerConfig.model = await resolveCopilotModel(providerConfig, { memoryDir });
	}
	const model = createInstrumentedChatModel(providerConfig, { memoryDir });

	// Validate email provider config at startup (non-blocking)
	if (config.email?.provider?.type) {
		const validation = validateProviderConfig(config.email.provider);
		if (!validation.valid) {
			logger.warn(
				{ errors: validation.errors },
				`[email] Provider config validation failed: ${validation.errors.join("; ")}`,
			);
		} else {
			// Attempt to create the provider to catch runtime errors early
			try {
				const provider = createEmailProvider(config.email.provider);
				const configValidation = provider.validateConfig();
				if (!configValidation.valid) {
					logger.warn(
						{ errors: configValidation.errors },
						`[email] Provider instance validation failed: ${configValidation.errors.join("; ")}`,
					);
				} else {
					logger.info(`[email] Provider "${config.email.provider.type}" validated successfully`);
				}
			} catch (err) {
				logger.warn(`[email] Provider creation failed: ${err.message}`);
			}
		}
	}

	// Validate webhook endpoint URLs against the outbound URL allowlist at
	// startup (issue #2918). Runs even when webhooks are disabled so operators
	// see misconfiguration early; never throws — one bad endpoint disables only
	// that endpoint (rejected names are logged with URLs redacted).
	const webhookAllowlist = config.api?.allowlist ?? [];
	const webhookValidation = validateWebhookEndpoints(config.webhooks, webhookAllowlist);
	if (webhookValidation.rejected.length > 0) {
		logger.warn(
			{ rejected: webhookValidation.rejected },
			`[webhook] ${webhookValidation.rejected.length} endpoint(s) rejected at startup`,
		);
	}

	// Register harness profile for subagents using config-derived model identifier.
	// The model name may contain colons (e.g. "qwen3.8:27b-mlx"), so we replace
	// them with hyphens to keep the "provider:model" key format valid — the
	// deepagents library rejects keys with more than one colon.
	const modelIdentifier = `${providerName}:${providerConfig.model.replace(/:/g, "-")}`;
	registerHarnessProfile(
		modelIdentifier,
		createHarnessProfile({
			excludedTools: ["execute", "grep", "ls"],
			toolDescriptionOverrides: {
				task: TASK_TOOL_DESCRIPTION,
			},
		}),
	);

	// Build tools from config — filter to orchestrator-only tools
	const buildOptions = {
		permissions: config.sandbox.permissions || [],
		allowedPaths: config.sandbox.paths,
		registry: skillRegistry,
		sessionsDir: join(config.appPath, config.memory.sessionsDir),
		contextDir: join(config.appPath, config.memory.contextDir),
		checkpointer,
		config,
	};

	// Build all tools, then filter to orchestrator-only set
	const allTools = await buildToolConfig(buildOptions);
	logger.info(
		{ tools: allTools.map((t) => ({ name: t.name, type: typeof t, lc: t?.lc })) },
		`All tools: ${allTools.length}`,
	);

	// Filter to orchestrator tools only — domain-specific tools go to subagents.
	// MCP tools are dynamic; include those classified for the orchestrator.
	const orchestratorToolNames = new Set(ORCHESTRATOR_TOOLS);
	const orchestratorTools = allTools.filter(
		(t) =>
			orchestratorToolNames.has(t.name) ||
			(MCP_TOOL_CLASSIFICATIONS[t.name] || []).includes("orchestrator"),
	);
	logger.info(
		{ tools: orchestratorToolNames.size },
		`Orchestrator tools: ${orchestratorToolNames.size}`,
	);

	const coreBackend = createCoreBackend();
	const contextBackend = createContextBackend();
	const contextRoute = "/" + config.memory.contextDir.replace(/^\.?\//, "");

	// Persistent store for cross-session memory. Null when agent.memory is
	// disabled, in which case the agent falls back to an ephemeral InMemoryStore
	// and no /memories/ route is registered.
	const persistentStore = createPersistentStore(config);

	// Custom backends from the `backends` config section (issue #2882).
	// Invalid backends are logged and skipped by the registry; built-in routes
	// take precedence when merging so custom routes can never shadow them.
	const customBackendRoutes = await loadCustomBackends(config);

	// Composite backend shared by the orchestrator, the summarization middleware
	// (which offloads conversation history to it), and the subagent filesystem
	// middleware built below — deepagents binds each subagent's filesystem tools
	// and eviction writes to the same backend the agent uses.
	// Wrapped with policy hooks when configured (issue #2868): hooks intercept
	// read/readRaw/write/edit/delete before operations reach any sub-backend.
	const policyHookDefs = config.sandbox?.policyHooks || [];
	const backend = withPolicyHooks(
		new CompositeBackend(coreBackend, {
			...customBackendRoutes,
			[contextRoute]: contextBackend,
			...(persistentStore && {
				"/memories/": new StoreBackend({
					store: persistentStore,
					namespace: createNamespaceFactory(config.agent.memory.namespace),
				}),
			}),
		}),
		createPolicyHookRunner(policyHookDefs),
	);
	if (policyHookDefs.length > 0) {
		logger.info(
			{ hooks: policyHookDefs.map((h) => h.hook) },
			`[policyHooks] ${policyHookDefs.length} policy hook(s) active`,
		);
	}

	// Resolve cloud sandbox backend (opt-in via sandbox.cloud.enabled)
	let cloudSandbox = null;
	try {
		cloudSandbox = await resolveSandboxBackend(config);
		if (cloudSandbox) {
			logger.info(
				{ provider: cloudSandbox.provider, sandboxId: cloudSandbox.sandboxId },
				"[sandbox] Cloud sandbox backend active",
			);
		}
	} catch (err) {
		logger.warn(
			{ error: err.message },
			"[sandbox] Cloud sandbox initialization failed; continuing without cloud sandbox",
		);
	}

	// Create subagent definitions with filtered tools and agent-specific skills
	const subagentDefinitions = await createSubagentDefinitions(
		allTools,
		model,
		skillRegistry,
		config,
		backend,
		skillPaths,
		config.sandbox.permissions || [],
	);

	// Combine sync and async subagent definitions. The deepagents library
	// auto-detects async entries by the presence of `graphId` and auto-wires
	// `createAsyncSubAgentMiddleware`, so async definitions are passed through
	// unchanged. Empty when `subAgentsAsync` is unconfigured (off by default).
	const asyncSubagentDefinitions = createAsyncSubagentDefinitions(config);

	// Compiled-graph subagent definitions (#2869): pre-compiled LangGraph
	// graphs from the `compiledGraphs` config, wrapped as deepagents
	// `CompiledSubAgent` entries. Fail-soft — invalid entries are logged and
	// skipped inside `loadCompiledGraphs`. Empty when `compiledGraphs` is
	// unconfigured (off by default).
	const loadedGraphs = await loadCompiledGraphs(config);
	const compiledSubagentDefinitions = createCompiledSubagentDefinitions(loadedGraphs, allTools);
	// Warn on name collisions with declarative agents — deepagents resolves
	// duplicates last-wins, so a collision silently shadows the declarative
	// definition and deserves a log line.
	const declarativeNames = new Set(subagentDefinitions.map((def) => def.name));
	for (const def of compiledSubagentDefinitions) {
		if (declarativeNames.has(def.name)) {
			logger.warn(
				{ compiledGraph: def.name },
				`[compiledGraphs] Compiled graph "${def.name}" collides with a declarative subagent name — the compiled definition takes precedence`,
			);
		}
	}

	const allSubagentDefinitions = [
		...subagentDefinitions,
		...asyncSubagentDefinitions,
		...compiledSubagentDefinitions,
	];

	// Subagent names dispatchable from the interpreter's task() global (#2870).
	// Validated against the agent.interpreterSubagents allowlist at build time.
	// The library-injected `general-purpose` subagent (#2883) joins the list
	// only when its opt-in flag is on, so allowlist validation tracks actual
	// availability.
	const subagentNames = [
		...allSubagentDefinitions.map((def) => def.name),
		...(config.agent.generalPurposeAgent ? ["general-purpose"] : []),
	];

	// All discovered skills are available to the orchestrator

	// Token-budget enforcement middleware. Registered LAST: AgentNode composes
	// the wrapModelCall chain backwards, so the last entry is innermost and
	// observes the final post-summarization/post-truncation message set.
	// Always returns a middleware; budget enforcement is conditional on
	// maxTokensMinute > 0, but context-window compaction and 429 retries are
	// always active. The `onContextWindowExceeded` callback compacts the context
	// via the agent's exposed compaction path and lets the middleware re-send.
	let compactOnContextWindowExceeded;
	const tokenBudgetMiddleware = createTokenBudgetMiddleware({
		maxTokensMinute: providerConfig.rateLimit?.maxTokensMinute,
		model,
		maxTokens: providerConfig.maxTokens,
		onContextWindowExceeded: async (err, request) => {
			if (typeof compactOnContextWindowExceeded === "function") {
				return compactOnContextWindowExceeded(err, request);
			}
		},
	});

	// Resolve the model's real context length at init. If it cannot be resolved
	// (unreachable, model not found, field absent) startup continues and the
	// configured context window is used.
	const contextLength = await getModelContextLength(providerConfig, { memoryDir });
	// Mutate the shared config singleton so the server-derived context window is
	// visible everywhere it is read (e.g. the /settings view and the TUI
	// status-bar context meter). `loadConfig()` is cached, so this is the same
	// object the SettingsPanel reads.
	if (contextLength !== undefined) {
		// Update the active provider's context window so the TUI status bar
		// spinner reflects the real model context length rather than the
		// configured default. `providerName` is the config key (e.g. "openai").
		if (config.providers?.[providerName]) {
			config.providers[providerName].contextWindow = contextLength;
		}
	}

	// Copilot 403 retry middleware. Registered LAST so it is innermost and
	// retries the raw model call. Only wired for GitHub Copilot connections,
	// which signal rate limiting with 403 (the OpenAI SDK only retries
	// 408/409/429/>=500, so a Copilot 403 would otherwise pass through).
	const copilotRetryMiddleware =
		providerConfig.type === "github-copilot"
			? createCopilotRetryMiddleware({ maxRetries: 3 })
			: null;

	// Model fallback middleware. Positioned after the retry middleware so it
	// only activates after retries are exhausted. Accepts an ordered list of
	// `provider:model` strings from `config.fallbackModels`. When the primary
	// model fails with a provider-side error (500/502/503/504/429/408 or
	// network error), transparently switches to the next model in the chain.
	const fallbackModels = config.fallbackModels;
	const modelFallbackMiddleware =
		Array.isArray(fallbackModels) && fallbackModels.length > 0
			? createModelFallbackMiddleware({
					fallbackModels,
					config,
					createModel: createInstrumentedChatModel,
					modelOptions: { memoryDir },
					onFallback: (info) => {
						logger.warn(
							{ event: "model.fallback", ...info },
							`[telemetry] Model fallback activated: ${info.from} -> ${info.to}`,
						);
					},
				})
			: null;

	// Replacement for deepagents' FilesystemMiddleware with an eviction ceiling
	// fixed to fit image payloads. The library evicts any ToolMessage whose
	// stringified content exceeds `toolTokenLimitBeforeEvict * 4` characters
	// (default 20,000 tokens -> 80,000 chars), which destroys the `image`
	// tool's base64 JSON before the model can see it.
	// Displaces the library default via same-name merge in `mergeMiddlewareStack`.
	// The name is asserted in tests: if it drifts, a second copy stacks and the
	// bug survives while looking fixed.
	const filesystemMiddleware = createEvictionAwareFilesystemMiddleware({
		backend,
		permissions: config.agent.permissions,
		model,
	});

	// Summarization middleware: compacts the conversation when the context
	// reaches `contextFraction` of the resolved context window. The trigger is
	// expressed in tokens because the model instance does not expose
	// `profile.maxInputTokens` (which the fraction trigger requires); the
	// resolved context length is the authoritative window. When the window
	// cannot be resolved, the middleware falls back to the library's
	// model-profile defaults.
	const contextFraction = config.summarization?.contextFraction ?? 0.8;
	const keepMessages = config.summarization?.keepMessages;
	const summarizationMiddleware = createSummarizationMiddleware({
		model,
		backend,
		...(contextLength > 0
			? { trigger: { type: "tokens", value: Math.floor(contextLength * contextFraction) } }
			: {}),
		keep: { type: "messages", value: keepMessages },
	});

	// deepagents 1.17.0 stores `messages` as per-step deltas (full copy every 50
	// updates) by default. That delta channel replays an aborted run's partial
	// assistant message into the next turn on the same thread, so a message sent
	// mid-turn resumes the aborted conversation instead of starting fresh. Declare
	// `messages` as a full-copy channel (MessagesValue) to restore the pre-1.17.0
	// behavior; deepAgentStateSchema merges this over its default delta fields.
	const stateSchema = new StateSchema({ messages: MessagesValue });

	// Per-tool human-in-the-loop approval (issue #2872). Null when
	// `agent.interruptOn` is unconfigured or every entry was invalid (off by
	// default — no middleware registered, behavior unchanged). Registered
	// before the summarization/token-budget middlewares so tool-call gating
	// happens before tool execution while those stay innermost.
	const hitlMiddleware = buildHitlMiddleware(
		config,
		orchestratorTools.map((t) => t.name),
	);

	// Transient error resilience middleware (issue #2844): model retry and
	// tool-allowlist retry. Empty when `agent.resilience` is unconfigured
	// (no-op defaults), so behavior is unchanged. Model fallback is NOT built
	// here — it is the `modelFallbackMiddleware` registered above (#2890).
	const resilienceMiddleware = buildResilienceMiddlewares(config.agent.resilience);

	// Webhook lifecycle hook (issue #2918): delivers async subagent task
	// outcomes to configured webhook endpoints. Registered only when
	// `webhooks.enabled` is true, so the default stack is unchanged.
	const webhookNotifyMiddleware =
		config.webhooks?.enabled === true ? createWebhookNotifyMiddleware({ config }) : null;

	const agent = createDeepAgent({
		model,
		tools: orchestratorTools,
		systemPrompt,
		generalPurposeAgent: config.agent.generalPurposeAgent,
		store: persistentStore ?? new InMemoryStore(),
		backend,
		stateSchema,
		contextSchema,
		subagents: allSubagentDefinitions,
		permissions: config.agent.permissions,
		...(skillPaths.length > 0 && { skills: skillPaths }),
		...(checkpointer && { checkpointer }),
		middleware: [
			filesystemMiddleware,
			// Interpreter-dispatched subagents (issue #2870): the QuickJS REPL
			// exposes a `task()` global that dispatches configured subagents
			// programmatically. Orchestration patterns available to the model:
			//   1. Fan-out/synthesize — Promise.all over task() calls, merge in JS
			//   2. Classify-and-act — one classification dispatch, branch in JS
			//   3. Adversarial verification — worker dispatch, then a critic
			//   4. Tournament — pairwise elimination rounds via concurrent task()
			//   5. Loop-until-done — JS while loop until a typed result passes
			// Concurrency is bounded by agent.interpreterSubagentConcurrency;
			// dispatchable types are gated by the agent.interpreterSubagents
			// allowlist (empty = all configured subagents).
			createInterpreterAllowlistMiddleware(config),
			createCodeInterpreterMiddleware(buildInterpreterSubagentOptions(config, subagentNames)),
			...(skillPaths.length > 0
				? [
						createSkillsMiddleware({
							registry: skillRegistry,
							sources: skillPaths,
							tools: orchestratorTools,
							permissions: config.sandbox.permissions || [],
						}),
					]
				: []),
			// PII redaction at the model-call boundary (issue #2847). Empty
			// when `agent.pii` is unconfigured or disabled (the default).
			...buildPiiMiddlewares(config.agent.pii),
			// Dynamic system prompt sections (issue #2865): appended after the
			// static prompt and memory, before token-budget accounting so the
			// injected text is charged. No-op when `dynamicPrompt` is disabled.
			createDynamicSystemPromptMiddleware({
				fragments: config.dynamicPrompt?.enabled ? config.dynamicPrompt.fragments : [],
				maxSectionChars: config.dynamicPrompt?.maxSectionChars,
			}),
			// Tool-approval gating (issue #2872). Empty when `agent.interruptOn`
			// is unconfigured (the default).
			...(hitlMiddleware ? [hitlMiddleware] : []),
			// Webhook delivery of async subagent task outcomes (issue #2918).
			// Empty when `webhooks.enabled` is false (the default).
			...(webhookNotifyMiddleware ? [webhookNotifyMiddleware] : []),
			summarizationMiddleware,
			...(modelFallbackMiddleware ? [modelFallbackMiddleware] : []),
			...(copilotRetryMiddleware ? [copilotRetryMiddleware] : []),
			tokenBudgetMiddleware,
			// Transient error resilience (issue #2844). Empty when
			// `agent.resilience` is unconfigured (opt-in). Positioned after the
			// token-budget middleware so retries happen within a single window
			// charge, and before context calibration so the final request is
			// measured as sent.
			...resilienceMiddleware,
			// Runaway protection: per-run/per-thread model and tool call caps.
			// Empty when `callLimits` is unconfigured (opt-in).
			...buildCallLimitMiddlewares(config.callLimits, checkpointer),
			// Innermost: measures the request exactly as sent, against the raw response.
			createContextCalibrationMiddleware({ model }),
		],
		streamTransformers: [() => createTurnTransformer()],
	});

	// Expose a compaction path so the TUI can manually compress the context
	// window on demand. The callback is bound to the agent instance and accepts
	// a LangGraph runnable config (with `thread_id`), an optional session state
	// manager to sync, plus optional options.
	agent.compactContext = async (runnableConfig, sessionState, options) =>
		compactAgentContext(agent, runnableConfig, sessionState, {
			keepRecent: keepMessages,
			...options,
			backend,
			model,
		});

	// Wire the middleware's 400 context-window handler. It runs inside a graph
	// step, so it compacts the request in memory and hands back the matching
	// `_summarizationEvent` for the middleware to persist via a `Command`;
	// `updateState` from here would be overwritten when the step commits.
	compactOnContextWindowExceeded = async (err, request) =>
		compactRequest(request, {
			model,
			backend,
			keep: keepMessages,
			threadId: request?.runtime?.configurable?.thread_id,
		});

	// Expose the MCP adapters (if any) so the caller can close them on shutdown.
	// `allTools` is an array with the adapters attached as a property when MCP
	// servers are configured.
	const mcpAdapters = allTools.mcpAdapters;

	// Expose the resolved model context length so the caller can propagate it to
	// the TUI explicitly (e.g. the status-bar context window) instead of the
	// orchestrator mutating the shared config singleton. `undefined` when the
	// context length could not be resolved.
	return { agent, model, systemPrompt, mcpAdapters, contextLength, cloudSandbox };
}
