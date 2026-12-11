import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { createChatModel } from "../../src/provider/openai.js";
import { getRetryDelayMs, DEFAULT_RETRY_AFTER_MS } from "../../src/provider/shared.js";
import {
	getActiveModelName,
	getActiveProviderName,
	selectProvider,
} from "../../src/provider/index.js";

describe("createChatModel", () => {
	let savedEnv = {};

	beforeEach(() => {
		savedEnv = { SUB_AGENT_TEMPERATURE: process.env.SUB_AGENT_TEMPERATURE };
		delete process.env.SUB_AGENT_TEMPERATURE;
	});

	afterEach(() => {
		if (savedEnv.SUB_AGENT_TEMPERATURE !== undefined) {
			process.env.SUB_AGENT_TEMPERATURE = savedEnv.SUB_AGENT_TEMPERATURE;
		} else {
			delete process.env.SUB_AGENT_TEMPERATURE;
		}
	});
	it("returns a ChatOpenAI instance", () => {
		const config = {
			model: "gpt-4o",
			temperature: 0.7,
			maxTokens: 4096,
			credentials: { apiKey: "sk-test" },
			base_url: "https://api.openai.com/v1",
		};

		const model = createChatModel(config);
		assert.ok(model !== null && model !== undefined);
	});

	it("passes model to ChatOpenAI constructor", () => {
		const config = {
			model: "llama3.1",
			temperature: 0.5,
			maxTokens: 2048,
			credentials: { apiKey: "local-key" },
			base_url: "http://localhost:11434/v1",
		};

		const model = createChatModel(config);
		// Verify the model property is accessible on the returned instance
		assert.ok(model.model === "llama3.1");
	});

	it("passes temperature to ChatOpenAI constructor", () => {
		const config = {
			model: "gpt-4",
			temperature: 1.2,
			maxTokens: 1024,
			credentials: { apiKey: "sk-test" },
			base_url: "https://api.openai.com/v1",
		};

		const model = createChatModel(config);
		assert.strictEqual(model.temperature, 1.2);
	});

	it("passes base_url as configuration.baseURL", () => {
		const config = {
			model: "test",
			temperature: 0.7,
			maxTokens: 4096,
			credentials: { apiKey: "x" },
			base_url: "http://localhost:11434/v1",
		};

		const model = createChatModel(config);
		assert.strictEqual(model.clientConfig?.baseURL, "http://localhost:11434/v1");
	});

	it("passes credentials.apiKey as openAIApiKey", () => {
		const config = {
			model: "test",
			temperature: 0.7,
			maxTokens: 4096,
			credentials: { apiKey: "my-secret-key" },
			base_url: "https://api.openai.com/v1",
		};

		const model = createChatModel(config);
		assert.strictEqual(model.apiKey, "my-secret-key");
	});

	it("enables streaming by default", () => {
		const config = {
			model: "test",
			temperature: 0.7,
			maxTokens: 4096,
			credentials: { apiKey: "sk-test" },
			base_url: "https://api.openai.com/v1",
		};

		const model = createChatModel(config);
		assert.strictEqual(model.streaming, true);
	});

	it("allows disabling streaming via config", () => {
		const config = {
			model: "test",
			temperature: 0.7,
			maxTokens: 4096,
			credentials: { apiKey: "sk-test" },
			base_url: "https://api.openai.com/v1",
			streaming: false,
		};

		const model = createChatModel(config);
		assert.strictEqual(model.streaming, false);
	});

	it("passes maxRetries to ChatOpenAI constructor", () => {
		const config = {
			model: "test",
			temperature: 0.7,
			maxTokens: 4096,
			credentials: { apiKey: "sk-test" },
			base_url: "https://api.openai.com/v1",
			rateLimit: { maxRetries: 3 },
		};

		const model = createChatModel(config);
		assert.strictEqual(model.caller.maxRetries, 3);
	});

	it("passes default maxRetries when not specified", () => {
		const config = {
			model: "test",
			temperature: 0.7,
			maxTokens: 4096,
			credentials: { apiKey: "sk-test" },
			base_url: "https://api.openai.com/v1",
		};

		const model = createChatModel(config);
		assert.strictEqual(model.caller.maxRetries, 6);
	});

	it("passes maxConcurrency to ChatOpenAI constructor when specified", () => {
		const config = {
			model: "test",
			temperature: 0.7,
			maxTokens: 4096,
			credentials: { apiKey: "sk-test" },
			base_url: "https://api.openai.com/v1",
			rateLimit: { maxRetries: 6, maxConcurrency: 5 },
		};

		const model = createChatModel(config);
		assert.strictEqual(model.caller.maxConcurrency, 5);
	});

	it("omits maxConcurrency when not specified in rateLimit", () => {
		const config = {
			model: "test",
			temperature: 0.7,
			maxTokens: 4096,
			credentials: { apiKey: "sk-test" },
			base_url: "https://api.openai.com/v1",
			rateLimit: { maxRetries: 6 },
		};

		const model = createChatModel(config);
		// SDK defaults maxConcurrency to Infinity when not specified
		assert.ok(model.caller.maxConcurrency !== 5);
	});
});

describe("getRetryDelayMs", () => {
	it("defaults to 60s when no retry-after header is present", () => {
		const err = new Error("rate limited");
		err.status = 429;
		assert.strictEqual(getRetryDelayMs(err, DEFAULT_RETRY_AFTER_MS), 60_000);
	});

	it("uses the retry-after header value in seconds when present", () => {
		const err = new Error("rate limited");
		err.status = 429;
		err.headers = { "retry-after": "30" };
		assert.strictEqual(getRetryDelayMs(err, DEFAULT_RETRY_AFTER_MS), 30_000);
	});

	it("uses the retry-after header value in seconds when present on response", () => {
		const err = new Error("rate limited");
		err.status = 429;
		err.response = { headers: { "Retry-After": "5" } };
		assert.strictEqual(getRetryDelayMs(err, DEFAULT_RETRY_AFTER_MS), 5_000);
	});

	it("falls back to the default when the header is not a valid number or date", () => {
		const err = new Error("rate limited");
		err.status = 429;
		err.headers = { "retry-after": "not-a-number" };
		assert.strictEqual(getRetryDelayMs(err, DEFAULT_RETRY_AFTER_MS), 60_000);
	});
});

describe("selectProvider", () => {
	const config = () => ({
		providers: {
			copilot: { enabled: true, model: "claude-sonnet-5.5" },
			foundry: { enabled: false, model: "deepseek-v4.1-flash" },
			openai: { enabled: false },
		},
	});

	it("activates the named provider and returns it", () => {
		const cfg = config();
		assert.strictEqual(selectProvider(cfg, "foundry"), "foundry");
		assert.strictEqual(getActiveProviderName(cfg), "foundry");
		assert.strictEqual(getActiveModelName(cfg), "deepseek-v4.1-flash");
	});

	it("deactivates every other provider", () => {
		const cfg = config();
		selectProvider(cfg, "foundry");
		assert.strictEqual(cfg.providers.copilot.enabled, false);
		assert.strictEqual(cfg.providers.openai.enabled, false);
	});

	it("is idempotent for the already-active provider", () => {
		const cfg = config();
		assert.strictEqual(selectProvider(cfg, "copilot"), "copilot");
		assert.strictEqual(getActiveProviderName(cfg), "copilot");
	});

	it("rejects an unknown provider and lists the configured ones", () => {
		const cfg = config();
		assert.throws(
			() => selectProvider(cfg, "nope"),
			/Unknown provider "nope"\. Configured: copilot, foundry, openai/,
		);
		// A rejected selection must not change the active provider.
		assert.strictEqual(getActiveProviderName(cfg), "copilot");
	});

	it("rejects a provider key that exists but holds no configuration", () => {
		const cfg = { providers: { copilot: { enabled: true }, empty: null } };
		assert.throws(() => selectProvider(cfg, "empty"), /Unknown provider "empty"/);
	});
});
