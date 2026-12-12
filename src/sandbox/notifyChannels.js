import { logger } from "../shared/logger.js";
import { filterUrl } from "./urlFilter.js";

/**
 * Redact a URL for logging.
 *
 * Telegram bot tokens are embedded in the URL path
 * (`https://api.telegram.org/bot<token>/sendMessage`), and Slack/Discord webhook
 * URLs carry a secret path segment too. Only the origin is safe to log.
 *
 * @param {string} url - The URL to redact
 * @returns {string} The URL origin, or a generic placeholder when unparseable
 */
export function redactUrl(url) {
	try {
		return new URL(url).origin;
	} catch {
		return "<invalid url>";
	}
}

/**
 * Validate configured notify channel URLs against the outbound URL policy.
 *
 * Runs at config load rather than at call time: the set of URLs is fixed by
 * configuration, so validating once catches mistakes before any request and
 * prevents a bad entry from becoming an SSRF vector at runtime.
 *
 * A rejected entry is dropped from the returned channels — it disables only that
 * channel and never throws, so one bad entry cannot take down config loading.
 *
 * @param {object} notifyConfig - The `notify` config section
 * @param {object} [notifyConfig.channels] - Named channel entries keyed by name
 * @returns {{ channels: object, rejected: string[] }} Valid channels and the names that were rejected
 */
export function validateNotifyChannels(notifyConfig = {}) {
	const channels = notifyConfig.channels || {};
	const valid = {};
	const rejected = [];

	for (const [name, channel] of Object.entries(channels)) {
		const validation = filterUrl(channel?.url, []);
		if (!validation.allowed) {
			// Never log the raw URL — it may carry a credential in its path.
			logger.warn(
				`[notify] channel "${name}" rejected: ${validation.reason} (${redactUrl(channel?.url)})`,
			);
			rejected.push(name);
			continue;
		}
		valid[name] = channel;
	}

	return { channels: valid, rejected };
}
