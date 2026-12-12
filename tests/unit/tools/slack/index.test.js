import { test, describe, before, after } from "node:test";
import assert from "node:assert";
import {
	createSlackProvider,
	getActiveProvider,
	validateProviderConfig,
	SlackProvider,
} from "../../../../src/tools/slack/index.js";

describe("Slack Tools — index exports", () => {
	test("should export createSlackProvider function", () => {
		assert.strictEqual(typeof createSlackProvider, "function");
	});

	test("should export getActiveProvider function", () => {
		assert.strictEqual(typeof getActiveProvider, "function");
	});

	test("should export validateProviderConfig function", () => {
		assert.strictEqual(typeof validateProviderConfig, "function");
	});

	test("should export SlackProvider class", () => {
		assert.strictEqual(typeof SlackProvider, "function");
	});
});

describe("createSlackProvider", () => {
	test("throws when config is missing", () => {
		assert.throws(() => createSlackProvider(), /Slack provider config required/);
	});

	test("throws when config type is missing", () => {
		assert.throws(() => createSlackProvider({}), /Slack provider config required/);
	});

	test("creates SlackProvider for slack type", () => {
		const provider = createSlackProvider({ type: "slack", botToken: "xoxb-test" });
		assert.ok(provider instanceof SlackProvider);
	});

	test("throws for unknown type", () => {
		assert.throws(() => createSlackProvider({ type: "discord" }), /Unknown slack provider type/);
	});
});

describe("validateProviderConfig", () => {
	const saved = {};
	before(() => {
		saved.bot = process.env.SLACK_BOT_TOKEN;
		saved.app = process.env.SLACK_APP_TOKEN;
	});

	after(() => {
		if (saved.bot === undefined) delete process.env.SLACK_BOT_TOKEN;
		else process.env.SLACK_BOT_TOKEN = saved.bot;
		if (saved.app === undefined) delete process.env.SLACK_APP_TOKEN;
		else process.env.SLACK_APP_TOKEN = saved.app;
	});

	test("invalid when SLACK_BOT_TOKEN missing", () => {
		delete process.env.SLACK_BOT_TOKEN;
		const result = validateProviderConfig({ mode: "notify" });
		assert.strictEqual(result.valid, false);
		assert.ok(result.errors.some((e) => e.includes("SLACK_BOT_TOKEN")));
	});

	test("valid when SLACK_BOT_TOKEN present in notify mode", () => {
		process.env.SLACK_BOT_TOKEN = "xoxb-test";
		const result = validateProviderConfig({ mode: "notify" });
		assert.strictEqual(result.valid, true);
		assert.deepStrictEqual(result.errors, []);
	});

	test("invalid in conversation mode without SLACK_APP_TOKEN", () => {
		delete process.env.SLACK_APP_TOKEN;
		const result = validateProviderConfig({ mode: "conversation" });
		assert.strictEqual(result.valid, false);
		assert.ok(result.errors.some((e) => e.includes("SLACK_APP_TOKEN")));
	});

	test("valid in conversation mode with both tokens", () => {
		process.env.SLACK_BOT_TOKEN = "xoxb-test";
		process.env.SLACK_APP_TOKEN = "xapp-test";
		const result = validateProviderConfig({ mode: "conversation" });
		assert.strictEqual(result.valid, true);
	});
});

describe("getActiveProvider", () => {
	const saved = {};
	before(() => {
		saved.bot = process.env.SLACK_BOT_TOKEN;
	});

	after(() => {
		if (saved.bot === undefined) delete process.env.SLACK_BOT_TOKEN;
		else process.env.SLACK_BOT_TOKEN = saved.bot;
	});

	test("returns null when credentials missing", () => {
		delete process.env.SLACK_BOT_TOKEN;
		assert.strictEqual(getActiveProvider({}), null);
	});

	test("returns provider when credentials present", () => {
		process.env.SLACK_BOT_TOKEN = "xoxb-test";
		const provider = getActiveProvider({});
		assert.ok(provider instanceof SlackProvider);
	});
});
