import { z } from "zod";

/**
 * Configuration for per-run and per-thread model and tool call limits.
 *
 * Provides runaway protection by capping the number of model invocations and
 * tool calls. All fields are optional positive integers; absent means no limit.
 * Thread-level limits require a checkpointer for state persistence across runs.
 *
 * @typedef {Object} CallLimitsConfig
 * @property {number} [modelRunLimit] - Maximum model calls per run
 * @property {number} [modelThreadLimit] - Maximum model calls per thread
 * @property {number} [toolRunLimit] - Maximum tool calls per run
 * @property {number} [toolThreadLimit] - Maximum tool calls per thread
 */
export const CallLimitsSchema = z
	.object({
		modelRunLimit: z.number().int().positive().optional(),
		modelThreadLimit: z.number().int().positive().optional(),
		toolRunLimit: z.number().int().positive().optional(),
		toolThreadLimit: z.number().int().positive().optional(),
	})
	.strict()
	.default({});
