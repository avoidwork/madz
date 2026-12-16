import { z } from "zod";

/**
 * Per-subagent temperature overrides, keyed by agent name.
 * @type {z.ZodRecord}
 */
export const SubAgentsTemperatureSchema = z
	.record(z.string(), z.number().min(0).max(2))
	.default({});
