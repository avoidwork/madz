import { z } from "zod";

/**
 * Condition gating a dynamic prompt fragment on a runtime feature flag.
 * The fragment's text is appended only when the run's context has
 * `featureFlags[featureFlag] === true`.
 */
export const DynamicPromptFragmentConditionSchema = z.object({
	/** Name of the runtime context feature flag that gates the fragment. */
	featureFlag: z.string().min(1),
});

/**
 * A declarative dynamic prompt fragment: prompt text appended to the system
 * message when the named runtime feature flag is enabled.
 */
export const DynamicPromptFragmentSchema = z.object({
	/** Condition that must hold for the fragment to be appended. */
	when: DynamicPromptFragmentConditionSchema,
	/** Prompt section text appended when the condition holds. */
	text: z.string().min(1),
});

/**
 * Dynamic system prompt configuration (issue #2865).
 *
 * Controls the `dynamicSystemPrompt` middleware: declarative prompt fragments
 * gated on runtime feature flags, plus the per-section size cap. Defaults are
 * production-safe — with no configuration, no dynamic sections are appended.
 */
export const DynamicPromptSchema = z.object({
	/** Whether dynamic prompt sections are enabled. Default: false. */
	enabled: z.boolean().default(false),
	/** Maximum characters per dynamic section; larger sections are dropped. Default: 8000. */
	maxSectionChars: z.number().int().min(1).default(8000),
	/** Declarative fragments appended when their feature flag is enabled. Default: []. */
	fragments: z.array(DynamicPromptFragmentSchema).default([]),
});
