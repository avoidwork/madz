import { z } from "zod";

/**
 * Per-run and per-thread call limits for runaway protection.
 *
 * When configured, the orchestrator registers the langchain
 * `modelCallLimitMiddleware` and `toolCallLimitMiddleware` with these limits.
 * Thread limits are only applied when a checkpointer is present, because
 * thread-level counting requires state persisted across runs.
 *
 * The whole section is optional (defaults to `{}`); when present, the run
 * limits are required and the thread limits are optional.
 * @type {z.ZodObject}
 */
export const CallLimitsSchema = z
	.object({
		modelRunLimit: z.number().int().positive(),
		modelThreadLimit: z.number().int().positive().optional(),
		toolRunLimit: z.number().int().positive(),
		toolThreadLimit: z.number().int().positive().optional(),
	})
	.optional();
