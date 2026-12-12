import { SocketModeClient } from "@slack/socket-mode";
import { logger } from "../../shared/logger.js";
import { appendEvent } from "./inbox.js";

const MESSAGE_EVENTS = new Set(["message"]);

/**
 * Slack Socket Mode listener. Subscribes to message events, acknowledges each
 * envelope (required — unacked events are retried by Slack), and persists them
 * to the durable inbox. Reconnection is delegated to the SDK's built-in
 * auto-reconnect, which handles Slack's periodic connection refreshes.
 */
export class SlackListener {
	/**
	 * @param {object} options - Listener options
	 * @param {string} options.appToken - Slack app-level token (xapp-)
	 * @param {object} [options.client] - SocketModeClient instance (test injection)
	 * @param {function} [options.onFallback] - Invoked when the socket cannot start
	 */
	constructor(options = {}) {
		this.appToken = options.appToken;
		this.client = options.client || null;
		this.onFallback = options.onFallback || null;
		this.running = false;
		this._shutdown = false;
	}

	/**
	 * Start the listener. Resolves once the connection is established or the
	 * connection attempt fails (in which case the fallback is invoked).
	 * @returns {Promise<boolean>} True when the socket is connected
	 */
	async start() {
		if (this.running) return true;
		this.running = true;
		this._shutdown = false;
		try {
			const client = this.client || new SocketModeClient({ appToken: this.appToken });
			this.client = client;
			client.on("message", (payload) => {
				this._handleEvent(payload).catch((err) => {
					logger.error(`[slack-listener] event handling failed: ${err.message}`);
				});
			});
			await client.start();
			logger.info("[slack-listener] Socket Mode connected");
			return true;
		} catch (err) {
			logger.error(`[slack-listener] start failed: ${err.message}`);
			this.running = false;
			if (this.onFallback) this.onFallback(err);
			return false;
		}
	}

	/**
	 * Handle an inbound event payload, acknowledge its envelope, and persist
	 * it to the inbox. The SDK emits `{ ack, envelope_id, body, event, ... }`
	 * for each events_api envelope; acking is required so Slack does not retry.
	 * @param {object} payload - SDK event payload
	 * @returns {Promise<void>}
	 */
	async _handleEvent(payload) {
		const body = payload?.body || payload;
		const type = body?.event?.type || body?.type;
		if (!MESSAGE_EVENTS.has(type)) {
			// Still ack non-message envelopes so Slack stops retrying them.
			await this._ack(payload);
			return;
		}
		const event = body.event || body;
		if (event.channel && event.ts) {
			const result = await appendEvent({
				eventId: body.event_id || `${event.channel}:${event.ts}`,
				channel: event.channel,
				ts: event.ts,
				text: event.text || "",
			});
			if (result.added) {
				logger.debug(`[slack-listener] event persisted: ${event.channel}`);
			}
		}
		await this._ack(payload);
	}

	/**
	 * Acknowledge the event envelope via the SDK-provided ack function.
	 * @param {object} payload - SDK event payload
	 * @returns {Promise<void>}
	 */
	async _ack(payload) {
		if (typeof payload?.ack === "function") {
			try {
				await payload.ack();
			} catch (err) {
				logger.debug(`[slack-listener] ack failed: ${err.message}`);
			}
		}
	}

	/**
	 * Stop the listener and close the connection cleanly.
	 * @returns {Promise<void>}
	 */
	async stop() {
		this._shutdown = true;
		this.running = false;
		if (this.client) {
			try {
				await this.client.disconnect();
			} catch (err) {
				logger.debug(`[slack-listener] disconnect error: ${err.message}`);
			}
		}
		logger.info("[slack-listener] stopped");
	}
}

/**
 * Create and start a Slack listener.
 * @param {object} options - Listener options (see SlackListener)
 * @returns {Promise<SlackListener>} The started listener
 */
export async function createListener(options) {
	const listener = new SlackListener(options);
	await listener.start();
	return listener;
}
