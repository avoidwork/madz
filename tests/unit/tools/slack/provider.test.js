import { test, describe, mock } from "node:test";
import assert from "node:assert";
import { SlackProvider } from "../../../../src/tools/slack/index.js";

describe("SlackProvider — Web API interaction", () => {
	test("send posts a message and returns ts", async () => {
		const client = {
			chat: {
				postMessage: async (args) => {
					assert.strictEqual(args.channel, "C1");
					assert.strictEqual(args.text, "hello");
					return { ts: "123.456" };
				},
			},
		};
		const provider = new SlackProvider({ botToken: "xoxb-test", client });
		const result = await provider.send({ channel: "C1", text: "hello" });
		assert.ok(result.ok);
		assert.strictEqual(result.ts, "123.456");
	});

	test("send surfaces API errors", async () => {
		const client = {
			chat: {
				postMessage: async () => {
					throw new Error("channel_not_found");
				},
			},
		};
		const provider = new SlackProvider({ botToken: "xoxb-test", client });
		const result = await provider.send({ channel: "C1", text: "hello" });
		assert.ok(!result.ok);
		assert.ok(result.error.includes("channel_not_found"));
	});

	test("listChannels maps channels", async () => {
		const client = {
			conversations: {
				list: async () => ({
					channels: [
						{ id: "C1", name: "general", is_private: false },
						{ id: "C2", name: "secret", is_private: true },
					],
				}),
			},
		};
		const provider = new SlackProvider({ botToken: "xoxb-test", client });
		const result = await provider.listChannels();
		assert.ok(result.ok);
		assert.strictEqual(result.channels.length, 2);
		assert.deepStrictEqual(result.channels[0], {
			id: "C1",
			name: "general",
			isPrivate: false,
		});
		assert.strictEqual(result.channels[1].isPrivate, true);
	});

	test("listChannels surfaces API errors", async () => {
		const client = {
			conversations: {
				list: async () => {
					throw new Error("not_authed");
				},
			},
		};
		const provider = new SlackProvider({ botToken: "xoxb-test", client });
		const result = await provider.listChannels();
		assert.ok(!result.ok);
		assert.ok(result.error.includes("not_authed"));
	});
});