import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { getActiveProvider } from "./index.js";
import { drainInbox } from "./inbox.js";
import { pollChannel } from "./poll.js";
import { loadConfig } from "../../config/loader.js";

const config = loadConfig();

/**
 * Slack tool implementation — send notifications and (in conversation mode)
 * receive inbound messages via the durable inbox.
 * @param {object} input - Tool input with action and input
 * @param {object} options - Runtime options
 * @returns {Promise<object>} Result object
 */
export async function slackImpl(input, options) {
	const { action } = input;
	const validActions = ["send", "receive", "listChannels"];

	if (!validActions.includes(action)) {
		return {
			ok: false,
			error: `Unknown action: "${action}". Valid actions: ${validActions.join(", ")}`,
		};
	}

	const slackConfig = config?.slack || {};
	const mode = slackConfig.mode === "conversation" ? "conversation" : "notify";

	if (action === "receive" && mode !== "conversation") {
		return {
			ok: false,
			error: 'receive requires conversation mode. Set config.slack.mode to "conversation".',
		};
	}

	const provider = options?._provider || getActiveProvider(slackConfig);
	if (!provider) {
		return {
			ok: false,
			error: "No slack provider configured. Set SLACK_BOT_TOKEN via environment variables.",
		};
	}

	switch (action) {
		case "send": {
			if (!input.channel) {
				return { ok: false, error: "Channel is required" };
			}
			if (!input.text) {
				return { ok: false, error: "Text is required" };
			}
			try {
				const result = await provider.send(input);
				if (!result.ok) return { ok: false, error: result.error };
				return { ok: true, ts: result.ts, channel: input.channel };
			} catch (err) {
				return { ok: false, error: `Slack send failed: ${err.message}` };
			}
		}

		case "receive": {
			try {
				const drained = await drainInbox();
				if (!drained.ok) return { ok: false, error: drained.error };
				// Fallback: when the inbox is empty, poll configured channels.
				if (drained.events.length === 0 && Array.isArray(input.channels)) {
					const events = [];
					for (const channel of input.channels) {
						const polled = await pollChannel({
							client: provider.client,
							channel,
						});
						if (!polled.ok) return { ok: false, error: polled.error };
					}
					const again = await drainInbox();
					events.push(...again.events);
					return { ok: true, count: events.length, events };
				}
				return { ok: true, count: drained.events.length, events: drained.events };
			} catch (err) {
				return { ok: false, error: `Slack receive failed: ${err.message}` };
			}
		}

		case "listChannels": {
			try {
				const result = await provider.listChannels();
				if (!result.ok) return { ok: false, error: result.error };
				return { ok: true, count: result.channels.length, channels: result.channels };
			} catch (err) {
				return { ok: false, error: `Slack listChannels failed: ${err.message}` };
			}
		}

		default:
			return { ok: false, error: `Unknown action: "${action}"` };
	}
}

/**
 * Single Slack tool with action parameter dispatching to provider operations.
 */
export const slack = tool(async (input, options) => slackImpl(input, options), {
	name: "slack",
	description:
		"Slack messaging. Actions: send (post a message to a channel/DM), " +
		"receive (drain inbound messages — conversation mode only), " +
		"listChannels (list channels available to the bot).",
	schema: z
		.object({
			action: z.enum(["send", "receive", "listChannels"]).describe("Action to perform"),
			channel: z.string().optional().describe("Channel ID or name (send)"),
			text: z.string().optional().describe("Message text (send)"),
			channels: z
				.array(z.string())
				.optional()
				.describe("Channels to poll as receive fallback (receive)"),
		})
		.passthrough(),
});
