import { SocketModeClient } from "@slack/socket-mode";
import { logger } from "../../shared/logger.js";
import { appendEvent } from "./inbox.js";

const MAX_RECONNECT_ATTEMPTS = 5;
const RECONNECT_BASE_DELAY_MS = 1000;
const MESSAGE_EVENTS = new Set(["message"]);

/**
 * Slack Socket Mode listener. Subscribes to message events and persists them
 * to the durable inbox. Reconnects with backoff; falls back to polling when
 * the socket cannot be maintained.
 */
export class SlackListener {
	/**
	 * @param {object} options - Listener options
	 * @param {string} options.appToken - Slack app-level token (xapp-)
	 * @param {object} [options.client] - SocketModeClient instance (test injection)
	 * @param {function} [options.onFallback] - Invoked when the socket is unrecoverable
	 */
	constructor(options = {}) {
		this.appToken = options.appToken;
		this.client = options.client || null;
		this.onFallback = options.onFallback || null;
		this.running = false;
		this.reconnectAttempts = 0;
		this._shutdown = false;
	}

	/**
	 * Start the listener. Resolves once the connection is established or the
	 * retry budget is exhausted (in which case the fallback is invoked).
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
			client.on("disconnected", () => {
				this._onDisconnected().catch((err) => {
					logger.error(`[slack-listener] reconnect failed: ${err.message}`);
				});
			});
			await client.start();
			this.reconnectAttempts = 0;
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
	 * Handle an inbound event payload and persist it to the inbox.
	 * @param {object} payload - Slack event payload
	 * @returns {Promise<void>}
	 */
	async _handleEvent(payload) {
		const body = payload?.body || payload;
		const type = body?.event?.type || body?.type;
		if (!MESSAGE_EVENTS.has(type)) return;
		const event = body.event || body;
		if (!event.channel || !event.ts) return;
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

	/**
	 * Reconnect with exponential backoff; invoke the fallback when the retry
	 * budget is exhausted.
	 * @returns {Promise<void>}
	 */
	async _onDisconnected() {
		if (this._shutdown || !this.running) return;
		this.reconnectAttempts += 1;
		if (this.reconnectAttempts > MAX_RECONNECT_ATTEMPTS) {
			logger.error("[slack-listener] reconnect budget exhausted — falling back");
			this.running = false;
			if (this.onFallback) this.onFallback(new Error("reconnect budget exhausted"));
			return;
		}
		const delay = RECONNECT_BASE_DELAY_MS * 2 ** (this.reconnectAttempts - 1);
		await new Promise((resolve) => setTimeout(resolve, delay));
		if (this._shutdown) return;
		try {
			await this.client.start();
			this.reconnectAttempts = 0;
			logger.info("[slack-listener] reconnected");
		} catch (err) {
			logger.error(`[slack-listener] reconnect attempt failed: ${err.message}`);
			await this._onDisconnected();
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
