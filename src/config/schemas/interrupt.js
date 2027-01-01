import { z } from "zod";

/**
 * Per-tool interrupt configuration.
 * Each tool may declare an `allowedDecisions` array of non-empty, unique
 * strings representing the valid decisions for HITL interrupts on that tool.
 * @type {z.ZodObject}
 */
export const ToolInterruptSchema = z
	.object({
		allowedDecisions: z
			.array(z.string().trim().min(1))
			.refine((items) => new Set(items).size === items.length, "allowedDecisions must be unique")
			.min(1, "allowedDecisions must not be empty"),
	})
	.strict();

/**
 * Interrupt configuration section.
 * Maps tool names to their per-tool interrupt settings.
 * @type {z.ZodObject}
 */
export const InterruptSchema = z
	.object({
		tools: z.record(z.string(), ToolInterruptSchema).default({}),
	})
	.strict()
	.default({});
