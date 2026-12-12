import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { loadConfig } from "../../config/loader.js";
import { NOTIFY_DEFAULT_TIMEOUT, NOTIFY_MAX_MESSAGE_CHARS } from "../../config/schemas/notify.js";
import { validateNotifyChannels } from "../../sandbox/notifyChannels.js";
import { logger } from "../../shared/logger.js";

const config = loadConfig();

/**
 * Build the request for a provider.
 *
 * Slack and Discord webhooks accept a JSON body carrying the message text.
 * Telegram posts to its bot send-message endpoint with a chat identifier.
 *
 * @param {object} channel - Resolved channel config entry
 * @param {string} channel.type - Provider type: "slack" | "discord" | "telegram"
 * @param {string} channel.url - Endpoint URL (Telegram: the bot API base)
 * @param {string} [channel.chatId] - Telegram chat identifier
 * @param {string} message - Message text to deliver
 * @returns {{ ok: true, url: string, body: object } | { ok: false, error: string }}
 */
export function buildRequest(channel, message) {
	if (channel.type === "telegram") {
		if (!channel.chatId) {
			return { ok: false, error: "Telegram channel is missing a chatId" };
		}
		const base = channel.url.replace(/\/$/, "");
		return {
			ok: true,
			url: `${base}/sendMessage`,
			body: { chat_id: channel.chatId, text: message },
		};
	}

	// slack and discord both accept { text }
	return { ok: true, url: channel.url, body: { text: message } };
}

/**
 * Map a failed HTTP response to a legible error.
 *
 * Rate limits are reported distinctly and are never retried here — backoff
 * belongs to the caller, not to a tool call.
 *
 * @param {number} status - HTTP status code
 * @param {string} [bodyText] - Response body, truncated for the message
 * @returns {string} Error description
 */
export function describeFailure(status, bodyText = "") {
	const detail = bodyText ? `: ${bodyText.slice(0, 200)}` : "";
	if (status === 429) return `rate limited by provider (HTTP 429)${detail}`;
	return `provider returned HTTP ${status}${detail}`;
}

/**
 * Deliver a message to a configured notify channel.
 *
 * The destination is resolved from config by channel name; the caller never
 * supplies a URL. Every request is bounded by an AbortController timeout.
 *
 * @param {object} input - Tool input
 * @param {string} input.channel - Configured channel name
 * @param {string} input.message - Message text to deliver
 * @param {object} [options] - Runtime options
 * @param {Function} [options._fetch] - Transport override for tests
 * @param {object} [options._config] - Config override for tests
 * @returns {Promise<{ ok: boolean, channel?: string, error?: string }>} Result
 */
export async function notifyImpl(input, options = {}) {
	const { channel: channelName, message } = input || {};
	const config = options._config || loadConfig();
	const notifyConfig = config?.notify || {};
	// URLs are validated against the outbound URL policy before use. Validation
	// normally happens at config load; re-checking here keeps the guarantee even
	// when a config object is injected or assembled outside the loader.
	const { channels } = validateNotifyChannels(notifyConfig);

	const channel = channels[channelName];
	if (!channel) {
		const known = Object.keys(channels);
		const hint = known.length ? ` Configured channels: ${known.join(", ")}.` : "";
		return { ok: false, error: `Unknown notify channel: "${channelName}".${hint}` };
	}

	const request = buildRequest(channel, message);
	if (!request.ok) return { ok: false, error: request.error };

	const timeout = channel.timeout || notifyConfig.timeout || NOTIFY_DEFAULT_TIMEOUT;
	const doFetch = options._fetch || fetch;

	const controller = new AbortController();
	const timeoutId = setTimeout(() => controller.abort(), timeout);
	try {
		const resp = await doFetch(request.url, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(request.body),
			signal: controller.signal,
		});
		clearTimeout(timeoutId);

		if (!resp.ok) {
			const bodyText = await resp.text().catch(() => "");
			// Never log the message body or the URL — both may carry sensitive data.
			logger.debug(`[notify] delivery to "${channelName}" failed with HTTP ${resp.status}`);
			return { ok: false, error: describeFailure(resp.status, bodyText) };
		}

		return { ok: true, channel: channelName };
	} catch (err) {
		clearTimeout(timeoutId);
		if (controller.signal.aborted) {
			return { ok: false, error: `notify request timed out after ${timeout}ms` };
		}
		return { ok: false, error: `notify delivery failed: ${err.message}` };
	}
}

/**
 * Push-notification tool schema.
 *
 * Deliberately carries no URL, token, or chat identifier: the destination is
 * resolved from server-side config so the model can name a channel but cannot
 * choose a host.
 */
export const notifySchema = z.object({
	channel: z.string().min(1).describe("Configured channel name to deliver to"),
	message: z.string().min(1).max(NOTIFY_MAX_MESSAGE_CHARS).describe("Message text to deliver"),
});

/**
 * One-way push notification to a configured webhook endpoint.
 *
 * Supports Slack incoming webhooks, Discord webhooks, and the Telegram bot API.
 * Delivery targets are configured by the operator; this tool never accepts a URL.
 */
// The wrapper binds config at module scope, matching the email tool. Tests
// inject a config through `notifyImpl` directly, or via `options._config`.
export const notify = tool(async (input) => notifyImpl(input, { config }), {
	name: "notify",
	description:
		"Send a one-way push notification to a configured webhook endpoint. " +
		"Providers: Slack incoming webhook, Discord webhook, Telegram bot API. " +
		"Pass a configured `channel` name and the `message` text. " +
		"Delivery targets are operator-configured — this tool does not accept a URL. " +
		"Returns { ok: true, channel } on delivery, or { ok: false, error } on failure. " +
		"This tool only sends; it has no receive or inbox capability.",
	schema: notifySchema,
});
