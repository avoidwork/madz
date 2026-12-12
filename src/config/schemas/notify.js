import { z } from "zod";

/**
 * Supported push-notification providers.
 *
 * Each provider is a single HTTPS POST — no SDK is required. Slack and Discord
 * accept a JSON body carrying the message text; Telegram posts to its bot
 * send-message endpoint with a chat identifier.
 */
export const NOTIFY_PROVIDER_TYPES = ["slack", "discord", "telegram"];

/** Default per-request timeout in milliseconds, matching the jira/confluence tools. */
export const NOTIFY_DEFAULT_TIMEOUT = 30000;

/** Upper bound on message length. Providers reject far longer payloads anyway. */
export const NOTIFY_MAX_MESSAGE_CHARS = 4000;

/**
 * One named push destination.
 *
 * The endpoint is a credential: anyone holding a webhook URL can post to it.
 * It therefore lives in server-side config and is never accepted as tool input,
 * so the model can name a channel but cannot choose a host. This follows the
 * same principle as the slack schema — config lives server-side so the model
 * cannot change it without operator action.
 */
export const NotifyChannelSchema = z.object({
	/** Provider that will receive the message. */
	type: z.enum(NOTIFY_PROVIDER_TYPES),
	/**
	 * Webhook URL to POST to. For `telegram` this is the bot API base
	 * (`https://api.telegram.org/bot<token>`), which embeds the token — so the
	 * raw URL must never be logged. Validated against the outbound URL policy
	 * at config load.
	 */
	url: z.string().url(),
	/**
	 * Telegram chat identifier. Configured rather than supplied per call so the
	 * destination stays fully server-resolved. Required for `telegram` only.
	 *
	 * Coerced to a string because the config loader parses numeric-looking env
	 * values into numbers, and Telegram chat ids are large negative integers
	 * that would otherwise arrive as a number (and risk precision loss).
	 */
	chatId: z.coerce.string().optional(),
	/**
	 * Per-channel timeout override in milliseconds. Falls back to `notify.timeout`.
	 *
	 * Coerced from a string because the config loader materializes env vars as
	 * strings, and `timeout` is a DROPPED_KEY container — so `NOTIFY_CHANNELS_<NAME>_TIMEOUT`
	 * arrives here as text rather than a number.
	 */
	timeout: z.coerce.number().int().positive().optional(),
});

/**
 * Policy for the `notify` tool: one-way push delivery to configured webhook
 * endpoints. Lives in server-side config so the model cannot add a destination
 * or enable the tool without operator action.
 */
export const NotifySchema = z.object({
	/** Register the `notify` tool. Defaults to false — opt-in. Env: `NOTIFY_ENABLED`. */
	enabled: z.boolean().default(false),
	/**
	 * Named push destinations, keyed by the channel name the tool accepts.
	 * Dynamic keys are supported by the config loader's env materialization.
	 */
	channels: z.record(z.string(), NotifyChannelSchema).default({}),
	/**
	 * Default per-request timeout in milliseconds for channels without an override.
	 *
	 * Coerced from a string for the same reason as the per-channel override: the
	 * loader drops `timeout` from env-var path derivation, so `NOTIFY_TIMEOUT`
	 * arrives as text.
	 */
	timeout: z.coerce.number().int().positive().default(NOTIFY_DEFAULT_TIMEOUT),
});
