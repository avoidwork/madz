import { z } from "zod";
import { ResilienceSchema } from "./resilience.js";

/**
 * Configuration for the structured-decision tool.
 * @type {z.ZodObject}
 */
export const DecisionSchema = z.object({
	baseUrl: z.string().default(""),
	model: z.string().default("tev1:4b"),
});

/**
 * Cross-session persistent memory configuration for the agent store channel.
 * Controls whether the orchestrator uses a durable store (and the `/memories/`
 * composite-backend route) or falls back to the ephemeral InMemoryStore.
 * @type {z.ZodObject}
 */
export const AgentMemorySchema = z.object({
	enabled: z.boolean().default(true),
	namespace: z.enum(["thread", "assistant", "static"]).default("thread"),
	storePath: z.string().optional(),
	/**
	 * Per-namespace read-only access control. Maps namespace prefix strings
	 * to `{ readOnly: boolean }` objects. When a namespace's first segment
	 * matches a key with `readOnly: true`, mutation operations targeting
	 * that namespace are rejected. Default: empty object (all writable).
	 * @type {z.ZodRecord}
	 */
	readOnlyNamespaces: z.record(z.string(), z.object({ readOnly: z.boolean() })).default({}),
});

/**
 * A single PII detector rule. `type` names a built-in detector (email,
 * credit_card, ip, mac_address, url) or a custom type; `pattern` is a regex
 * string that turns a custom type into a concrete detector. `strategy`
 * controls how matches are handled before the model call.
 * @type {z.ZodObject}
 */
export const PiiDetectorSchema = z.object({
	type: z.string(),
	strategy: z.enum(["redact", "mask", "hash", "block"]),
	pattern: z.string().optional(),
});

/**
 * PII redaction configuration for the model-call boundary. Opt-in: when
 * `enabled` is false (the default) no PII middleware is registered and
 * behavior is unchanged. Defaults to email/redact + credit_card/mask.
 * @type {z.ZodObject}
 */
export const PiiSchema = z.object({
	enabled: z.boolean().default(false),
	detectors: z.array(PiiDetectorSchema).default([
		{ type: "email", strategy: "redact" },
		{ type: "credit_card", strategy: "mask" },
	]),
});

/**
 * A single per-tool human-in-the-loop review policy (issue #2872).
 * `allowedDecisions` restricts which reviewer decisions the tool accepts;
 * `description` customizes the approval prompt; `rejectionMessage` is the
 * fallback feedback text when the user rejects without supplying their own.
 * @type {z.ZodObject}
 */
export const InterruptOnEntrySchema = z.object({
	allowedDecisions: z
		.array(z.enum(["approve", "edit", "reject", "respond"]))
		.min(1)
		.default(["approve", "edit", "reject", "respond"]),
	description: z.string().optional(),
	rejectionMessage: z.string().optional(),
});

/**
 * Agent runtime configuration section.
 * @type {z.ZodObject}
 */
export const AgentSchema = z.object({
	recursionLimit: z.number().int().positive().default(1000),
	decision: DecisionSchema.default({}),
	memory: AgentMemorySchema.default(AgentMemorySchema.parse({})),
	sampling: z.boolean().default(true),
	silent: z.boolean().default(false),
	/**
	 * Global kill switch for subagent fork mode (#2848). When false (default),
	 * any `mode: "fork"` declared on an agent definition is stripped before the
	 * subagent spec reaches the deepagents SDK, so all subagents run isolated.
	 * When true, fork-capable agents inherit the parent's conversation history
	 * (compacted) — at the cost of prompt-cache prefixes.
	 * @type {z.ZodBoolean}
	 */
	subagentForkMode: z.boolean().default(false),
	/**
	 * Opt-in enable flag for deepagents' auto-injected `general-purpose`
	 * catch-all subagent (#2883). When false (default), no general-purpose
	 * subagent exists and behavior is unchanged. When true, the library
	 * injects it with the orchestrator's model, tools, backend, and
	 * permissions — a delegation target for open-ended tasks.
	 * @type {z.ZodBoolean}
	 */
	generalPurposeAgent: z.boolean().default(false),
	bundledSkills: z.boolean().default(true),
	bundledSkillOverrides: z.array(z.string()).default([]),
	autoContinueLimit: z.number().int().positive().default(1000),
	/**
	 * Declarative filesystem permissions for the orchestrator agent.
	 * Each entry is a permission rule object understood by the deepagents SDK
	 * (v1.9.1+). An empty array means no restrictions (default).
	 * @type {z.ZodArray}
	 */
	permissions: z.array(z.any()).default([]),
	/**
	 * PII redaction at the model-call boundary (issue #2847).
	 * @type {z.ZodObject}
	 */
	pii: PiiSchema.default(PiiSchema.parse({})),
	/**
	 * Allowlist of subagent types dispatchable from the QuickJS code
	 * interpreter's `task()` global (issue #2870). Each entry must name a
	 * configured subagent. Absent or empty means all configured subagents
	 * are dispatchable (default-on, matching the library default).
	 * @type {z.ZodArray}
	 */
	interpreterSubagents: z.array(z.string()).default([]),
	/**
	 * Maximum concurrent `task()` subagent dispatches per interpreter
	 * evaluation (issue #2870). Positive integer; defaults to 8.
	 * @type {z.ZodNumber}
	 */
	interpreterSubagentConcurrency: z.number().int().positive().default(8),
	/**
	 * Per-tool human-in-the-loop review policies (issue #2872). Maps tool
	 * names to `true` (pause, allow all decisions), `false` (auto-approve),
	 * or an `InterruptOnEntrySchema` object. Empty by default — no tool is
	 * gated and behavior is unchanged.
	 * @type {z.ZodRecord}
	 */
	interruptOn: z.record(z.string(), z.union([z.boolean(), InterruptOnEntrySchema])).default({}),
	/**
	 * Transient error resilience configuration (issue #2844): model retry
	 * with exponential backoff and tool-allowlist-scoped retry. Model
	 * fallback lives in the top-level `fallbackModels` section (#2890),
	 * not here. Defaults are no-op — the feature is opt-in.
	 * @type {z.ZodObject}
	 */
	resilience: ResilienceSchema.default({}),
});
