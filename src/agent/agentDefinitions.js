/**
 * Consolidated agent definitions — data-driven configuration.
 * Each entry maps an agent name to its prompt file and description.
 */

import { readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig } from "../config/loader.js";
import { logger } from "../shared/logger.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROMPTS_DIR = join(__dirname, "..", "..", "prompts");

// Token replaced in each subagent prompt when agent.silent is enabled. Mirrors
// the orchestrator's RULE_31_INSTRUCTION token in src/memory/prompts.js.
const SILENT_MODE_TOKEN = "<!-- SILENT_MODE_INSTRUCTION -->";

// Silent-mode directive injected when agent.silent is enabled. Matches the
// orchestrator's RULE_31_SILENT text so subagents behave the same way.
const SILENT_MODE_INSTRUCTION =
	"### SILENT MODE\nRemain silent while working. Tool calls are not speech — invoke tools without any accompanying text or preamble. Do not emit commentary, progress updates, narration, or reasoning aloud between tool calls or after tool results. Your reasoning is internal; the user sees only your final response. Speak once, at the end, when delivering the answer to the user's request.";

// Always-on scope-discipline directive appended to every subagent prompt.
// Injected unconditionally from createAgentDefinition() so all subagents carry
// the rule without duplicating the text across the individual prompt files.
const SCOPE_DISCIPLINE_INSTRUCTION =
	"### SCOPE DISCIPLINE\nStay anchored to the original instruction. When a search, read, or trace leads somewhere unrelated to the task, redirect back to the original instruction rather than following the tangent. Do not chase unrelated code, history, or behavior.";

// Always-on directive-execution directive appended to every subagent prompt.
// Injected unconditionally from createAgentDefinition() so all subagents treat
// clear user directions as commands to execute rather than propositions to
// validate, without duplicating the text across the individual prompt files.
const DIRECTIVE_EXECUTION_INSTRUCTION =
	"### DIRECTIVE EXECUTION\nTreat clear user directions as commands to execute, not propositions to validate. When given a clear, unambiguous directive, execute it cleanly and report the result — do not debate it, qualify it, hedge, or ask permission to do what was already instructed. The single exception is genuine ambiguity or a real risk of doing the wrong thing: then ask once, crisply, and do not argue or offer a menu of alternatives.";

// Token replaced in each subagent prompt with the network-egress directive.
// Mirrors the SILENT_MODE_TOKEN replacement mechanism.
const NETWORK_EGRESS_TOKEN = "<!-- NETWORK_EGRESS_INSTRUCTION -->";

// Always-on network-egress directive appended to every subagent prompt.
// Injected unconditionally from createAgentDefinition() so all subagents know
// to pass `network: true` to the restrictedProcess tool for network-dependent
// commands, without duplicating the text across the individual prompt files.
// Mirrors the NETWORK EGRESS RULE block carried by the skills.
const NETWORK_EGRESS_INSTRUCTION =
	"### NETWORK EGRESS\nShell commands that call `gh` (or any network service) must be executed with network egress enabled. The `restrictedProcess` tool denies network by default, so `gh` calls fail with a connection error unless `network: true` is passed.";

/**
 * Agent configuration entries.
 * @type {{ name: string, promptFile: string, description: string }[]}
 */
export const AGENT_CONFIGS = [
	{
		name: "coding",
		promptFile: "CODING.md",
		description:
			"Specialized agent for code editing, debugging, testing, and implementation tasks.",
	},
	{
		name: "search",
		promptFile: "SEARCH.md",
		description:
			"Specialized agent for multi-source search (web, docs, codebase) with synthesis into structured summaries.",
	},
	{
		name: "debug",
		promptFile: "DEBUG.md",
		description:
			"Specialized agent for error tracing, reproduction, and fix proposals with dedicated context.",
	},
	{
		name: "code-review",
		promptFile: "CODE_REVIEW.md",
		description:
			"Specialized agent for structured code reviews covering bugs, security, style, and performance.",
	},
	{
		name: "research",
		promptFile: "RESEARCH.md",
		description:
			"Specialized agent for multi-step research with source tracking and comprehensive reports.",
	},
	{
		name: "testing",
		promptFile: "TESTING.md",
		description: "Specialized agent for test generation, gap analysis, and coverage improvements.",
	},
	{
		name: "documentation",
		promptFile: "DOCUMENTATION.md",
		description:
			"Specialized agent for documentation updates, API docs generation, and changelog maintenance.",
	},
	{
		name: "security-audit",
		promptFile: "SECURITY_AUDIT.md",
		description:
			"Specialized agent for security scanning, dependency auditing, and vulnerability detection.",
	},
	{
		name: "performance",
		promptFile: "PERFORMANCE.md",
		description:
			"Specialized agent for performance benchmarking, bottleneck identification, and optimization suggestions.",
	},
	{
		name: "textEditor",
		promptFile: "TEXT_EDITOR.md",
		description:
			"Specialized agent for text processing — summarize, rewrite, tone adjustment, grammar correction, shorten, and expand.",
	},
	{
		name: "seoAnalyst",
		promptFile: "SEO_ANALYST.md",
		description:
			"Specialized agent for SEO analysis — keyword density, meta description generation, SERP analysis, and content optimization.",
	},
	{
		name: "translator",
		promptFile: "TRANSLATOR.md",
		description: "Specialized agent for multi-language translation and language detection.",
	},
];

/**
 * Domain error thrown when a subagent's final output does not conform to its
 * declared `responseFormat` schema. Validation fails closed: the raw text is
 * never passed through to the orchestrator (AGENTS.md §3.3).
 */
export class SubagentResponseFormatError extends Error {
	/**
	 * @param {string} agentName - Name of the subagent whose output failed validation
	 * @param {string[]} fieldPaths - Dotted field paths that failed validation
	 * @param {string} [message] - Optional override message
	 */
	constructor(agentName, fieldPaths, message) {
		super(
			message ??
				`Subagent "${agentName}" response failed responseFormat validation at: ${fieldPaths.join(", ")}`,
		);
		this.name = "SubagentResponseFormatError";
		/** @type {string} */
		this.agentName = agentName;
		/** @type {string[]} */
		this.fieldPaths = fieldPaths;
	}
}

/**
 * Create an agent definition with an asynchronously-loaded system prompt.
 * @param {string} name - Agent name identifier
 * @param {string} promptFile - Prompt filename (e.g., "CODING.md")
 * @param {string} description - Agent description
 * @param {Object} [responseFormat] - Optional Zod schema constraining the
 *   subagent's final output to a structured, validated result
 * @returns {Promise<{ name: string, description: string, systemPrompt: string, responseFormat?: Object }>}
 */
async function createAgentDefinition(name, promptFile, description, responseFormat) {
	const agent = {
		name,
		description,
		systemPrompt: "",
	};

	// Retain the optional responseFormat schema on the definition so
	// createSubagentDefinitions() can wire it onto the deepagents SubAgent
	// spec for structured-output validation.
	if (responseFormat !== undefined) {
		agent.responseFormat = responseFormat;
	}

	try {
		let prompt = await readFile(join(PROMPTS_DIR, promptFile), "utf-8");
		// Inject the silent-mode directive when agent.silent is enabled, or
		// remove the token entirely when it is disabled. Mirrors the
		// orchestrator's token replacement in src/memory/prompts.js.
		const silentEnabled = loadConfig()?.agent?.silent === true;
		const silentReplacement = silentEnabled ? SILENT_MODE_INSTRUCTION : "";
		prompt = prompt.replaceAll(SILENT_MODE_TOKEN, silentReplacement);
		// Replace the network-egress token with the always-on directive.
		prompt = prompt.replaceAll(NETWORK_EGRESS_TOKEN, NETWORK_EGRESS_INSTRUCTION);
		// Append the always-on scope-discipline directive to every subagent.
		agent.systemPrompt = `${prompt}\n\n${SCOPE_DISCIPLINE_INSTRUCTION}\n\n${DIRECTIVE_EXECUTION_INSTRUCTION}`;
		logger.debug(`[${name}] Prompt loaded (${agent.systemPrompt.length} chars)`);
	} catch (err) {
		logger.warn(`[${name}] Failed to load prompt: ${err.message}`);
	}

	return agent;
}

/**
 * Lazily-loaded agent definitions, populated on the first `getAllAgents()` call.
 * @type {{ name: string, description: string, systemPrompt: string }[] | null}
 */
let agents = null;

/**
 * Build all agent definitions from the consolidated config.
 * Loads prompts asynchronously on first call and caches the resolved array so
 * subsequent calls return the cached result without re-reading the prompt files.
 * @returns {Promise<{ name: string, description: string, systemPrompt: string }[]>}
 */
async function buildAllAgents() {
	if (agents === null) {
		agents = await Promise.all(
			AGENT_CONFIGS.map((cfg) =>
				createAgentDefinition(cfg.name, cfg.promptFile, cfg.description, cfg.responseFormat),
			),
		);
	}

	return agents;
}

/**
 * Get all agent definitions.
 * @returns {Promise<{ name: string, description: string, systemPrompt: string }[]>}
 */
export async function getAllAgents() {
	return buildAllAgents();
}
