import { WebClient } from "@slack/web-api";
import { logger } from "../../shared/logger.js";

/**
 * Slack provider — wraps the Slack Web API for send/list operations.
 */
export class SlackProvider {
	/**
	 * @param {object} config - Provider configuration
	 * @param {string} config.botToken - Slack bot token (xoxb-)
	 * @param {object} [config.client] - WebClient instance (test injection)
	 */
	constructor(config = {}) {
		this.botToken = config.botToken;
		this.client = config.client || new WebClient(config.botToken || process.env.SLACK_BOT_TOKEN);
	}

	/**
	 * Send a message to a channel or DM.
	 * @param {object} input - Send input
	 * @param {string} input.channel - Channel ID or name
	 * @param {string} input.text - Message text
	 * @returns {Promise<{ok: boolean, ts?: string, error?: string}>} Result
	 */
	async send(input) {
		try {
			const result = await this.client.chat.postMessage({
				channel: input.channel,
				text: input.text,
			});
			return { ok: true, ts: result.ts };
		} catch (err) {
			logger.error(`[slack] send failed: ${err.message}`);
			return { ok: false, error: `Slack send failed: ${err.message}` };
		}
	}

	/**
	 * List channels available to the bot.
	 * @returns {Promise<{ok: boolean, channels?: Array<object>, error?: string}>} Result
	 */
	async listChannels() {
		try {
			const result = await this.client.conversations.list({
				types: "public_channel,private_channel",
				limit: 200,
			});
			const channels = (result.channels || []).map((c) => ({
				id: c.id,
				name: c.name,
				isPrivate: c.is_private === true,
			}));
			return { ok: true, channels };
		} catch (err) {
			logger.error(`[slack] listChannels failed: ${err.message}`);
			return { ok: false, error: `Slack listChannels failed: ${err.message}` };
		}
	}
}

/**
 * Slack provider factory.
 * @param {object} config - Provider configuration
 * @param {string} config.type - Provider type: "slack"
 * @returns {SlackProvider}
 */
export function createSlackProvider(config) {
	if (!config || !config.type) {
		throw new Error("Slack provider config required: { type, ... }");
	}
	switch (config.type) {
		case "slack":
			return new SlackProvider(config);
		default:
			throw new Error(`Unknown slack provider type: ${config.type}. Supported: slack`);
	}
}

/**
 * Validate that the required Slack credentials are present in the environment.
 * @param {object} [config] - Slack config (mode-aware)
 * @param {string} [config.mode] - "notify" or "conversation"
 * @returns {{valid: boolean, errors: string[]}} Validation result
 */
export function validateProviderConfig(config = {}) {
	const errors = [];
	if (!process.env.SLACK_BOT_TOKEN) errors.push("SLACK_BOT_TOKEN is required");
	if (config.mode === "conversation" && !process.env.SLACK_APP_TOKEN) {
		errors.push("SLACK_APP_TOKEN is required for conversation mode");
	}
	return { valid: errors.length === 0, errors };
}

/**
 * Get the currently configured Slack provider, or null when unconfigured.
 * @param {object} [config] - Slack config
 * @returns {SlackProvider|null} Active provider
 */
export function getActiveProvider(config = {}) {
	const { valid } = validateProviderConfig(config);
	if (!valid) return null;
	return createSlackProvider({ type: "slack" });
}
