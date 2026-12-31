/**
 * Cloud sandbox provider configuration schema.
 *
 * Validates the `sandbox.cloud` section of config.yaml. Credentials are
 * never stored here — they come from environment variables only.
 */

import { z } from "zod";

/**
 * Supported cloud sandbox providers.
 * @type {string[]}
 */
export const CLOUD_SANDBOX_PROVIDERS = ["e2b", "daytona", "modal", "runloop", "deno", "agentcore"];

/**
 * Lifecycle scope for sandbox instances.
 * - "thread": one sandbox per conversation thread (default)
 * - "assistant": one sandbox per assistant identity (shared across threads)
 * - "static": a single long-lived sandbox for the process lifetime
 * @type {string[]}
 */
export const CLOUD_SANDBOX_SCOPES = ["thread", "assistant", "static"];

/**
 * Zod schema for the cloud sandbox configuration section.
 * @type {z.ZodObject}
 */
export const CloudSandboxSchema = z.object({
	/** Enable cloud sandbox providers. Default false (opt-in). */
	enabled: z.boolean().default(false),
	/** Provider identifier. Required when enabled. */
	provider: z.enum(CLOUD_SANDBOX_PROVIDERS).optional(),
	/** Sandbox TTL in seconds. Default 3600 (1 hour). */
	ttl: z.number().int().positive().default(3600),
	/** Lifecycle scope. Default "thread". */
	scope: z.enum(CLOUD_SANDBOX_SCOPES).default("thread"),
	/** Default environment variables injected into the sandbox. */
	env: z.record(z.string(), z.string()).default({}),
	/** Provider-specific template/image identifier. */
	template: z.string().optional(),
	/** Default execution timeout in milliseconds. Default 120000 (2 min). */
	timeout: z.number().int().positive().default(120_000),
});
