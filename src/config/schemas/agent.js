import { z } from "zod";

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
});
