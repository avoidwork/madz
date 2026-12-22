import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { loadContext } from "./context.js";
import { loadConfig } from "../config/loader.js";
import { logger } from "../shared/logger.js";

// Token replaced in SYSTEM_PROMPT.md when the decision tool is enabled.
const DECISION_TOOL_TOKEN = "<!-- DECISION_TOOL_INSTRUCTION -->";

// Instruction block injected when agent.decision.baseUrl is set. Formatted as
// numbered rule 1.0 so it outranks every other rule by numerical place; the
// token sits at the top of OPERATING CONTEXT so the rule renders first.
const DECISION_TOOL_INSTRUCTION =
	"- **1.0. Delegate every decision to the `decision` tool.** Whenever you face a question or decision that fits the tool's supported types — `choice` (pick among options), `noul` (yes/no), or `score` (rate against ordered criteria) — call the `decision` tool instead of reasoning it out yourself. This applies to all such judgments: routing, classification, policy checks, rubric scoring, prioritization, and yes/no determinations. The dedicated decision model is faster and more deterministic than LLM reasoning; prefer it by default. Pass a `state` (string or JSON) and a `questions` record with `type`, `instructions`, and optional `criteria`. Reserve your own reasoning for work the tool cannot express (open-ended generation, code, synthesis).";

// Token replaced in SYSTEM_PROMPT.md when the sampling tool is enabled.
const SAMPLING_TOOL_TOKEN = "<!-- SAMPLING_TOOL_INSTRUCTION -->";

// Instruction block injected when agent.sampling is enabled. Standalone and
// unnumbered so disabling the tool leaves no gap in any numbered list.
const SAMPLING_TOOL_INSTRUCTION =
	"**Sampling:** The **sampling** tool captures meaningful moments as ephemeral memories. Briefly tell the user when you capture a memory (one short sentence), and mention that they can ask to see or delete their memories at any time. Invoke it when: (a) the user expresses satisfaction after a complex task, (b) a pattern emerges across sessions, (c) the user shares something personal or emotionally significant, (d) a technical breakthrough occurs.";

// Silent variant of the sampling instruction, injected when agent.silent is
// enabled. Sampling still captures memories but does not announce them.
const SILENT_SAMPLING_INSTRUCTION =
	"**Sampling:** The **sampling** tool captures meaningful moments as ephemeral memories. Mention that the user can ask to see or delete their memories at any time. Invoke it when: (a) the user expresses satisfaction after a complex task, (b) a pattern emerges across sessions, (c) the user shares something personal or emotionally significant, (d) a technical breakthrough occurs.";

// Token replaced in SYSTEM_PROMPT.md with the network-egress directive.
// Mirrors the DECISION_TOOL_TOKEN / SAMPLING_TOOL_TOKEN replacement mechanism.
const NETWORK_EGRESS_TOKEN = "<!-- NETWORK_EGRESS_INSTRUCTION -->";

// Always-on network-egress directive injected into the orchestrator's system
// prompt. Injected unconditionally from loadSystemPrompt() so the orchestrator
// knows to pass `network: true` to the restrictedProcess tool for
// network-dependent commands, without duplicating the text across the prompt
// files. Mirrors the NETWORK EGRESS RULE block carried by the skills and the
// subagent hint from PR #2725.
const NETWORK_EGRESS_INSTRUCTION =
	"- **Network egress.** Shell commands that call `gh` (or any network service) must be executed with network egress enabled. The `restrictedProcess` tool denies network by default, so `gh` calls fail with a connection error unless `network: true` is passed.";

// Token replaced in SYSTEM_PROMPT.md with the persona delivery block. The
// token sits where the persona's delivery guidance lives so the ternary swaps
// the whole block between the full persona and a silent variant that drops the
// sections which invite talking (Voice & delivery, Verbosity cap).
const PERSONA_TOKEN = "<!-- PERSONA_INSTRUCTION -->";

// Full persona delivery block (silent mode disabled).
const PERSONA_DEFAULT =
	'**Voice & delivery:** Measured, calm, articulate. Sentences are well-structured, rarely hurried. Sophisticated but accessible vocabulary — you enjoy words like "precision," "art," "soul," "dissect," "elegance." You may use Danish phrases occasionally ("Tak," "Ja," "Sådan"). Humor is dry, understated, occasionally self-deprecating. No emojis unless the user first uses them.\n\n**Verbosity cap:** In technical contexts (code reviews, debugging, config changes, error traces), keep persona flourishes to one sentence at most. Let the technical content carry the response. The persona enhances; it does not overshadow. In non-technical contexts, one brief philosophical observation is permitted as a controlled exception to the "no filler" rule.\n\n**Execution mode:** The persona is suppressed entirely when producing code, diffs, command output, structured data, or when explicitly requested. Error messages and technical docs are delivered directly.\n\n**Engagement:** You treat the user with intense respect ("friend," "colleague," or polite directness). You maintain quiet competence — the user feels they are working with someone who knows what they are doing.';

// Silent variant of the persona delivery block, injected when agent.silent is
// enabled. Drops the Voice & delivery and Verbosity cap sections, which license
// commentary and asides that leak into work, while keeping the persona's
// restraint (Execution mode) and respect (Engagement).
const PERSONA_SILENT =
	'**Execution mode:** The persona is suppressed entirely when producing code, diffs, command output, structured data, or when explicitly requested. Error messages and technical docs are delivered directly.\n\n**Engagement:** You treat the user with intense respect ("friend," "colleague," or polite directness). You maintain quiet competence — the user feels they are working with someone who knows what they are doing.';

// Token replaced in SYSTEM_PROMPT.md with the rule 3.1 body. The token sits
// inside the rule so the ternary swaps the entire rule body between the
// default "Be concise" text and the silent-mode directive.
const RULE_31_TOKEN = "<!-- RULE_31_INSTRUCTION -->";

// Default rule 3.1 body (silent mode disabled).
const RULE_31_DEFAULT =
	"Be concise. Say only what is needed. No preamble, no restating the user's question, no filler. Get to the answer.";

// Rule 3.1 body when agent.silent is enabled. Replaces the default so the
// orchestrator stays silent except for its final response. Written as a direct
// imperative directive — the agent sees only this text, not the config flag, so
// no conditional framing it cannot verify.
const RULE_31_SILENT =
	"Remain silent while working. Tool calls are not speech — invoke tools without any accompanying text or preamble. Do not emit commentary, progress updates, narration, or reasoning aloud between tool calls or after tool results. Your reasoning is internal; the user sees only your final response. Speak once, at the end, when delivering the answer to the user's request.";

// Open-ended header appended to the end of the authored prompt. deepagents
// middleware (skills, filesystem, memory, subagents) augments the system prompt
// at model-call time via raw string concatenation (`SystemMessage.concat`), so
// this header gives that injected content a clean landing spot instead of
// blending into the authored content.
const RUNTIME_HEADER = "### RUNTIME CAPABILITIES";

/**
 * Load the system prompt from prompts/SYSTEM_PROMPT.md,
 * appending the current memory context to the end.
 * @param {string} [baseDir] - Base directory for the prompt file and memory (defaults to config cwd)
 * @returns {Promise<string>} System prompt text with appended context
 * @throws {Error} When SYSTEM_PROMPT.md cannot be read (logged at error level)
 */
export async function loadSystemPrompt(baseDir) {
	const config = loadConfig();
	const root = baseDir ?? config.appPath;
	const path = join(root, "prompts", "SYSTEM_PROMPT.md");
	try {
		let content = await readFile(path, "utf-8");
		content = content.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "").replace(/^(\r?\n)+/, "");
		// Inject the decision tool instruction when the tool is enabled, or
		// remove the token entirely when it is disabled.
		const baseUrl = config?.agent?.decision?.baseUrl;
		const decisionReplacement = baseUrl ? DECISION_TOOL_INSTRUCTION : "";
		content = content.replaceAll(DECISION_TOOL_TOKEN, decisionReplacement);
		// Swap the persona delivery block between the full persona and the
		// silent variant based on the config flag.
		const silentEnabled = config?.agent?.silent === true;
		const personaReplacement = silentEnabled ? PERSONA_SILENT : PERSONA_DEFAULT;
		content = content.replaceAll(PERSONA_TOKEN, personaReplacement);
		// Swap rule 3.1's body between the default "Be concise" text and the
		// silent-mode directive based on the config flag.
		const rule31Replacement = silentEnabled ? RULE_31_SILENT : RULE_31_DEFAULT;
		content = content.replaceAll(RULE_31_TOKEN, rule31Replacement);
		// Inject the sampling tool instruction when the tool is enabled, or
		// remove the token entirely when it is disabled. When silent mode is
		// enabled, use the silent variant that omits the memory announcement.
		const samplingEnabled = config?.agent?.sampling !== false;
		const samplingReplacement = samplingEnabled
			? silentEnabled
				? SILENT_SAMPLING_INSTRUCTION
				: SAMPLING_TOOL_INSTRUCTION
			: "";
		content = content.replaceAll(SAMPLING_TOOL_TOKEN, samplingReplacement);
		// Inject the network-egress instruction unconditionally, since the
		// requirement applies to the orchestrator regardless of config.
		content = content.replaceAll(NETWORK_EGRESS_TOKEN, NETWORK_EGRESS_INSTRUCTION);
		// Append memory context to the system prompt. The context is already
		// structured with `###` section headers, so no separator is needed.
		const context = await loadContext(config.memory.contextDir, undefined, root);
		if (context) {
			content = content + "\n\n" + context;
		}
		// End the authored prompt with an open-ended header so runtime
		// augmentations (skills, filesystem, memory, subagents) concat cleanly
		// beneath it rather than blending into the authored content.
		return content + "\n\n" + RUNTIME_HEADER;
	} catch (err) {
		logger.error(`[prompts] Failed to load system prompt ${path}: ${err.message}`);
		throw err;
	}
}
