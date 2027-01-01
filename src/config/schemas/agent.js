import { z } from "zod";
import { ResilienceSchema } from "./resilience.js";

/**
 * Namespace strategy for the StoreBackend. Determines how keys are scoped:
 * - "thread" — per-thread, visible only when that thread resumes
 * - "assistant" — per-assistant, shared across the assistant's threads
 * - "static" — one global namespace, shared by everything
 * @type {z.ZodEnum<["thread", "assistant", "static"]>}
 */
export const StoreNamespaceSchema = z.enum(["thread", "assistant", "static"]);

/**
 * Configuration for the cross-session persistent memory store backend.
 * @type {z.ZodObject}
 */
export const StoreBackendConfigSchema = z.object({
	enabled: z.boolean().default(false),
	namespace: StoreNamespaceSchema.default("thread"),
	storePath: z.string().default("memory/store/store.json"),
});

/**
 * Configuration for the structured-decision tool.
 * @type {z.ZodObject}
 */
export const DecisionSchema = z.object({
	baseUrl: z.string().default(""),
	model: z.string().default("tev1:4b"),
});

/**
 * Agent runtime configuration section.
 * @type {z.ZodObject}
 */
export const AgentSchema = z.object({
	recursionLimit: z.number().int().positive().default(1000),
	decision: DecisionSchema.default({}),
	sampling: z.boolean().default(true),
	silent: z.boolean().default(false),
	bundledSkills: z.boolean().default(true),
	bundledSkillOverrides: z.array(z.string()).default([]),
	autoContinueLimit: z.number().int().positive().default(1000),
	resilience: ResilienceSchema.default({}),
	subagentForkMode: z.boolean().default(false),
	memory: StoreBackendConfigSchema.default({}),
	generalPurposeAgent: z.boolean().default(false),
});
