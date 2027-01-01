import { z } from "zod";

/**
 * Default per-attempt timeout in milliseconds, matching the notify tool.
 */
export const WEBHOOK_DEFAULT_TIMEOUT = 30000;

/**
 * Default maximum delivery attempts. The first try plus two retries.
 */
export const WEBHOOK_DEFAULT_MAX_ATTEMPTS = 3;

/**
 * Task-state events a webhook endpoint may subscribe to.
 *
 * `completed`, `failed`, and `waiting` mirror the async subagent lifecycle
 * states deepagents reports; `*` subscribes to every event.
 */
export const WEBHOOK_EVENTS = ["completed", "failed", "waiting", "*"];

/**
 * One named webhook endpoint.
 *
 * The signing secret is a credential: it is resolved from the environment
 * (e.g. `WEBHOOKS_ENDPOINTS_<NAME>_SECRET`) and is never stored in committed
 * config. The URL is validated against the outbound URL allowlist at config
 * load and again at delivery time, so a bad entry cannot become an SSRF vector.
 */
export const WebhookEndpointSchema = z.object({
	/** Endpoint URL to POST to. Validated against the outbound URL policy. */
	url: z.string().url(),
	/** Event types this endpoint subscribes to. Defaults to all events. */
	events: z.array(z.string()).default(["*"]),
	/**
	 * HMAC-SHA256 signing secret. Resolved from the environment, never
	 * committed. Optional so an endpoint can be configured without signing,
	 * though signing is strongly recommended.
	 */
	secret: z.string().optional(),
});

/**
 * Policy for webhook delivery of async subagent notifications. Lives in
 * server-side config so the model cannot add an endpoint or enable delivery
 * without operator action.
 */
export const WebhooksSchema = z.object({
	/** Register webhook delivery. Defaults to false — opt-in. Env: `WEBHOOKS_ENABLED`. */
	enabled: z.boolean().default(false),
	/**
	 * Per-attempt timeout in milliseconds.
	 *
	 * Coerced from a string because the config loader materializes env vars as
	 * strings, and `timeout` is a DROPPED_KEY container.
	 */
	timeout: z.coerce.number().int().positive().default(WEBHOOK_DEFAULT_TIMEOUT),
	/**
	 * Maximum delivery attempts (first try plus retries).
	 *
	 * Coerced from a string for the same reason as `timeout`.
	 */
	maxAttempts: z.coerce.number().int().positive().default(WEBHOOK_DEFAULT_MAX_ATTEMPTS),
	/**
	 * Named webhook endpoints, keyed by the endpoint name.
	 * Dynamic keys are supported by the config loader's env materialization.
	 */
	endpoints: z.record(z.string(), WebhookEndpointSchema).default({}),
});
