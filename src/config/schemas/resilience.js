import { z } from "zod";

/**
 * Model retry configuration.
 * Controls exponential backoff retry for transient model call failures.
 * @type {z.ZodObject}
 */
export const ModelRetrySchema = z.object({
	maxRetries: z.number().int().min(0).default(0),
	backoffFactor: z.number().min(1).default(2),
	initialDelayMs: z.number().int().positive().default(1000),
});

/**
 * Tool retry configuration.
 * Controls retry for transient tool call failures on explicitly listed tools.
 * @type {z.ZodObject}
 */
export const ToolRetrySchema = z.object({
	maxRetries: z.number().int().min(0).default(0),
	tools: z.array(z.string()).default([]),
});

/**
 * Resilience configuration section under `agent`.
 * Provides opt-in retry middleware for model and tool calls.
 * @type {z.ZodObject}
 */
export const ResilienceSchema = z.object({
	modelRetry: ModelRetrySchema.default({}),
	toolRetry: ToolRetrySchema.default({}),
});
