/**
 * Consolidated agent definitions — data-driven configuration.
 * Each entry maps an agent name to its prompt file and description.
 */

import { readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { toolStrategy } from "langchain";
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

// Severity enum shared by the analytical response schemas. Lowercase string
// literals keep the JSON schema simple for the model.
const SEVERITY = z.enum(["critical", "high", "medium", "low", "info"]);

// Structured-output response schemas for the analytical subagents. Each is a
// Zod object wrapped with langchain's `toolStrategy` — the provider-agnostic
// structured-output strategy that works with any function-calling model,
// unlike `providerStrategy` which requires native JSON-schema support in the
// model profile. Every schema carries a required `summary` string so the
// subagent can always convey narrative context alongside the structured data.
// deepagents compiles each subagent with its `responseFormat`, so the final
// result is a schema-validated object instead of free-text prose (#2846).
const SECURITY_AUDIT_RESPONSE = toolStrategy(
	z.object({
		summary: z.string().describe("Narrative overview of the security posture."),
		findings: z
			.array(
				z.object({
					title: z.string().describe("Short title of the finding."),
					severity: SEVERITY.describe("Severity of the finding."),
					location: z.string().describe("File, dependency, or component affected."),
					description: z.string().describe("What the vulnerability is and its impact."),
					remediation: z.string().describe("How to fix or mitigate the finding."),
				}),
			)
			.describe("Security findings, most severe first."),
	}),
);

const CODE_REVIEW_RESPONSE = toolStrategy(
	z.object({
		summary: z.string().describe("Narrative overview of the review."),
		findings: z
			.array(
				z.object({
					title: z.string().describe("Short title of the finding."),
					severity: SEVERITY.describe("Severity of the finding."),
					category: z
						.enum(["bug", "security", "performance", "style", "maintainability"])
						.describe("Category of the finding."),
					location: z.string().describe("File and line (or range) affected."),
					description: z.string().describe("What is wrong and why it matters."),
					suggestion: z.string().describe("Concrete fix or improvement."),
				}),
			)
			.describe("Review findings, most severe first."),
		approved: z.boolean().describe("Whether the reviewed code is approved as-is."),
	}),
);

const PERFORMANCE_RESPONSE = toolStrategy(
	z.object({
		summary: z.string().describe("Narrative overview of the performance analysis."),
		bottlenecks: z
			.array(
				z.object({
					title: z.string().describe("Short title of the bottleneck."),
					impact: z.enum(["high", "medium", "low"]).describe("Performance impact."),
					location: z.string().describe("Code path or resource affected."),
					description: z.string().describe("Why this is a bottleneck."),
					optimization: z.string().describe("Suggested optimization."),
				}),
			)
			.describe("Identified bottlenecks, highest impact first."),
	}),
);

const TESTING_RESPONSE = toolStrategy(
	z.object({
		summary: z.string().describe("Narrative overview of the testing analysis."),
		gaps: z
			.array(
				z.object({
					title: z.string().describe("Short title of the coverage gap."),
					severity: SEVERITY.describe("Risk posed by the gap."),
					location: z.string().describe("Module or behavior lacking coverage."),
					description: z.string().describe("What is untested and why it matters."),
					recommendation: z.string().describe("Test or coverage improvement to add."),
				}),
			)
			.describe("Coverage gaps, highest risk first."),
		coverageAssessment: z.string().describe("Overall assessment of current test coverage."),
	}),
);

const DEBUG_RESPONSE = toolStrategy(
	z.object({
		summary: z.string().describe("Narrative overview of the debugging session."),
		rootCause: z.string().describe("The identified root cause of the problem."),
		location: z.string().describe("File and line (or range) where the root cause lives."),
		fixProposal: z.string().describe("Concrete fix proposal, including code when applicable."),
		confidence: z.enum(["high", "medium", "low"]).describe("Confidence in the root cause."),
	}),
);

/**
 * Agent configuration entries.
 * @type {{ name: string, promptFile: string, description: string, responseFormat?: Object, mode?: string, interruptOn?: Object }[]}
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
		responseFormat: DEBUG_RESPONSE,
		// Fork-capable (#2848): needs the error trace and surrounding conversation.
		// Honored only when agent.subagentForkMode is enabled in config.
		mode: "fork",
	},
	{
		name: "code-review",
		promptFile: "CODE_REVIEW.md",
		description:
			"Specialized agent for structured code reviews covering bugs, security, style, and performance.",
		responseFormat: CODE_REVIEW_RESPONSE,
		// Fork-capable (#2848): needs the full diff discussion, not just a summary.
		mode: "fork",
	},
	{
		name: "research",
		promptFile: "RESEARCH.md",
		description:
			"Specialized agent for multi-step research with source tracking and comprehensive reports.",
		// Fork-capable (#2848): needs prior context about the user's goal.
		mode: "fork",
	},
	{
		name: "testing",
		promptFile: "TESTING.md",
		description: "Specialized agent for test generation, gap analysis, and coverage improvements.",
		responseFormat: TESTING_RESPONSE,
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
		responseFormat: SECURITY_AUDIT_RESPONSE,
	},
	{
		name: "performance",
		promptFile: "PERFORMANCE.md",
		description:
			"Specialized agent for performance benchmarking, bottleneck identification, and optimization suggestions.",
		responseFormat: PERFORMANCE_RESPONSE,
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
 * Create an agent definition with an asynchronously-loaded system prompt.
 * @param {string} name - Agent name identifier
 * @param {string} promptFile - Prompt filename (e.g., "CODING.md")
 * @param {string} description - Agent description
 * @param {Object} [responseFormat] - Structured-output response format
 *   (a langchain strategy) carried through to the built definition so the
 *   subagent returns typed results. Omitted from the definition when absent.
 * @param {string} [mode] - Context mode ("fork") declaring the agent is
 *   fork-capable (#2848). Carried through to the built definition only when
 *   present; whether the SDK honors it is gated at definition-build time in
 *   createSubagentDefinitions() on agent.subagentForkMode.
 * @param {Object} [interruptOn] - Per-subagent human-in-the-loop interrupt
 *   policy (#2873) mapping tool names to `boolean | InterruptOnConfig`
 *   entries. Carried through to the built definition only when present, so
 *   the deepagents SDK's `agentParams.interruptOn ?? defaultInterruptOn`
 *   resolution inherits the orchestrator's configuration when absent.
 * @returns {Promise<{ name: string, description: string, systemPrompt: string, responseFormat?: Object, mode?: string, interruptOn?: Object }>}
 */
async function createAgentDefinition(
	name,
	promptFile,
	description,
	responseFormat,
	mode,
	interruptOn,
) {
	const agent = {
		name,
		description,
		systemPrompt: "",
	};

	// Carry the structured-output response format through only when present,
	// so non-analytical agents do not carry an undefined `responseFormat` key.
	if (responseFormat !== undefined) {
		agent.responseFormat = responseFormat;
	}

	// Carry the fork-mode declaration through only when present, so isolated
	// agents do not carry an undefined `mode` key (mirrors responseFormat).
	if (mode !== undefined) {
		agent.mode = mode;
	}

	// Carry the interrupt policy through only when present, so agents without
	// an override do not carry an undefined `interruptOn` key (mirrors
	// responseFormat/mode). The deepagents SDK checks `if (spec.interruptOn)`
	// for truthiness, so an absent key cleanly inherits the orchestrator's
	// configuration via its `?? defaultInterruptOn` resolution.
	if (interruptOn !== undefined) {
		agent.interruptOn = interruptOn;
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
 * @type {{ name: string, description: string, systemPrompt: string, responseFormat?: Object, mode?: string, interruptOn?: Object }[] | null}
 */
let agents = null;

/**
 * Build all agent definitions from the consolidated config.
 * Loads prompts asynchronously on first call and caches the resolved array so
 * subsequent calls return the cached result without re-reading the prompt files.
 * @returns {Promise<{ name: string, description: string, systemPrompt: string, responseFormat?: Object, mode?: string, interruptOn?: Object }[]>}
 */
async function buildAllAgents() {
	if (agents === null) {
		agents = await Promise.all(
			AGENT_CONFIGS.map((cfg) =>
				createAgentDefinition(
					cfg.name,
					cfg.promptFile,
					cfg.description,
					cfg.responseFormat,
					cfg.mode,
					cfg.interruptOn,
				),
			),
		);
	}

	return agents;
}

/**
 * Get all agent definitions.
 * @returns {Promise<{ name: string, description: string, systemPrompt: string, responseFormat?: Object, mode?: string, interruptOn?: Object }[]>}
 */
export async function getAllAgents() {
	return buildAllAgents();
}
