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
 * A single PII detector declaration.
 * @type {z.ZodObject}
 */
export const PiiDetectorSchema = z.object({
	type: z.string().min(1),
	strategy: z.enum(["redact", "mask", "hash", "block"]),
	pattern: z.string().optional(),
});

/**
 * PII redaction configuration: opt-in detection and redaction at the
 * model-call boundary.
 * @type {z.ZodObject}
 */
export const PiiSchema = z.object({
	enabled: z.boolean().default(false),
	detectors: z.array(PiiDetectorSchema).default([]),
});

/**
 * Cross-session memory configuration: selects and scopes the durable store
 * backend. Disabled by default — when off, no store backend is attached.
 * @type {z.ZodObject}
 */
export const AgentMemorySchema = z
	.object({
		enabled: z.boolean().default(false),
		namespace: z.enum(["thread", "assistant", "static"]).default("thread"),
		storePath: z.string().default("memory/store/store.json"),
	})
	.prefault({});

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
	memory: AgentMemorySchema,
	generalPurposeAgent: z.boolean().default(false),
	pii: PiiSchema.default({ enabled: false, detectors: [] }),
});
