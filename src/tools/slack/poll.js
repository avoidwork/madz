import { logger } from "../../shared/logger.js";
import { appendEvent, loadCursors, saveCursor } from "./inbox.js";

/**
 * Poll a channel's history since the last persisted cursor and persist any
 * new events to the inbox. Used as the fallback when Socket Mode is
 * unavailable.
 * @param {object} options - Poll options
 * @param {WebClient} options.client - Slack Web API client
 * @param {string} options.channel - Channel ID to poll
 * @returns {Promise<{ok: boolean, count: number, error?: string}>} Result
 */
export async function pollChannel(options = {}) {
	const { client, channel } = options;
	if (!client || !channel) {
		return { ok: false, count: 0, error: "pollChannel requires client and channel" };
	}
	try {
		const cursors = await loadCursors();
		const oldest = cursors[channel];
		const result = await client.conversations.history({
			channel,
			oldest,
			limit: 50,
		});
		const messages = result.messages || [];
		let count = 0;
		let latestTs = oldest;
		for (const message of messages) {
			if (!latestTs || message.ts > latestTs) latestTs = message.ts;
			if (oldest && message.ts <= oldest) continue;
			const appended = await appendEvent({
				eventId: `poll:${channel}:${message.ts}`,
				channel,
				ts: message.ts,
				text: message.text || "",
			});
			if (appended.added) count += 1;
		}
		if (latestTs && latestTs !== oldest) {
			await saveCursor(channel, latestTs);
		}
		return { ok: true, count };
	} catch (err) {
		logger.error(`[slack-poll] poll failed for ${channel}: ${err.message}`);
		return { ok: false, count: 0, error: `Slack poll failed: ${err.message}` };
	}
}
