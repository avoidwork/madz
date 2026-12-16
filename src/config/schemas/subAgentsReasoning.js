import { z } from "zod";

/**
 * Per-subagent reasoning-effort overrides, keyed by agent name.
 * @type {z.ZodRecord}
 */
export const SubAgentsReasoningSchema = z
	.record(z.string(), z.enum(["low", "medium", "high"]))
	.default({});
