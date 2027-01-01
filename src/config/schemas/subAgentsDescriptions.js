import { z } from "zod";

/**
 * Per-subagent description overrides, keyed by agent name. When present,
 * the override replaces the generated description for that subagent.
 * @type {z.ZodRecord}
 */
export const SubAgentsDescriptionsSchema = z
	.record(z.string(), z.string().min(1))
	.default({});