import { z } from "zod";

/**
 * Model retry configuration for transient error resilience (issue #2844).
 * Retries model calls that fail with transient errors (HTTP 429, 5xx,
 * network timeouts, connection resets) with exponential backoff. Disabled
 * by default (`maxRetries: 0`).
 * @type {z.ZodObject}
 */
export const ModelRetrySchema = z.object({
	maxRetries: z.number().int().min(0).default(0),
	backoffFactor: z.number().min(1).default(2),
	initialDelayMs: z.number().int().min(0).default(1000),
});

/**
 * Tool retry configuration for tool-scoped transient error resilience
 * (issue #2844). Only tools listed in `tools` are retried; an empty list
 * (the default) disables tool retry entirely.
 * @type {z.ZodObject}
 */
export const ToolRetrySchema = z.object({
	maxRetries: z.number().int().min(0).default(0),
	tools: z.array(z.string()).default([]),
});

/**
 * Resilience configuration section for the agent stack (issue #2844).
 * Controls model retry and tool retry behavior. Model fallback is NOT part
 * of this section — it is delivered via the top-level `fallbackModels`
 * config and `createModelFallbackMiddleware` (#2890). All sub-sections
 * default to no-op values, so an unconfigured section changes nothing.
 * @type {z.ZodObject}
 */
export const ResilienceSchema = z.object({
	modelRetry: ModelRetrySchema.default({}),
	toolRetry: ToolRetrySchema.default({}),
});
