import { test, describe } from "node:test";
import assert from "node:assert";
import {
	GmailProviderSchema,
	GraphProviderSchema,
	ImapProviderSchema,
	EmailProviderSchema,
	EmailConfigSchema,
	OpenaiProviderConfigSchema,
	CopilotProviderConfigSchema,
} from "../../../src/config/schemas/providers.js";

describe("Email Provider Config Schemas", () => {
	describe("GmailProviderSchema", () => {
		test("should validate a complete Gmail config", () => {
			const result = GmailProviderSchema.safeParse({
				type: "gmail",
				clientId: "client-id",
				clientSecret: "client-secret",
				refreshToken: "refresh-token",
			});
			assert.strictEqual(result.success, true);
		});

		test("should accept minimal Gmail config with defaults", () => {
			const result = GmailProviderSchema.safeParse({});
			assert.strictEqual(result.success, true);
			assert.strictEqual(result.data.type, "gmail");
		});

		test("should reject invalid type", () => {
			const result = GmailProviderSchema.safeParse({ type: "invalid" });
			assert.strictEqual(result.success, false);
		});
	});

	describe("GraphProviderSchema", () => {
		test("should validate a complete Graph config", () => {
			const result = GraphProviderSchema.safeParse({
				type: "graph",
				tenantId: "tenant-id",
				clientId: "client-id",
				clientSecret: "client-secret",
				refreshToken: "refresh-token",
			});
			assert.strictEqual(result.success, true);
		});

		test("should accept minimal Graph config with defaults", () => {
			const result = GraphProviderSchema.safeParse({});
			assert.strictEqual(result.success, true);
			assert.strictEqual(result.data.type, "graph");
		});

		test("should reject invalid type", () => {
			const result = GraphProviderSchema.safeParse({ type: "invalid" });
			assert.strictEqual(result.success, false);
		});
	});

	describe("ImapProviderSchema", () => {
		test("should validate a complete IMAP config", () => {
			const result = ImapProviderSchema.safeParse({
				type: "imap",
				imapHost: "imap.gmail.com",
				imapPort: 993,
				imapSecure: true,
			});
			assert.strictEqual(result.success, true);
		});

		test("should accept minimal IMAP config with defaults", () => {
			const result = ImapProviderSchema.safeParse({});
			assert.strictEqual(result.success, true);
			assert.strictEqual(result.data.type, "imap");
			assert.strictEqual(result.data.imapHost, "imap.gmail.com");
			assert.strictEqual(result.data.imapPort, 993);
			assert.strictEqual(result.data.imapSecure, true);
		});

		test("should accept IMAP config with custom values", () => {
			const result = ImapProviderSchema.safeParse({
				imapHost: "custom.imap.com",
				imapPort: 143,
				imapSecure: false,
			});
			assert.strictEqual(result.success, true);
			assert.strictEqual(result.data.imapHost, "custom.imap.com");
			assert.strictEqual(result.data.imapPort, 143);
			assert.strictEqual(result.data.imapSecure, false);
		});
	});

	describe("EmailProviderSchema (discriminated union)", () => {
		test("should accept Gmail provider", () => {
			const result = EmailProviderSchema.safeParse({
				type: "gmail",
				clientId: "id",
				clientSecret: "secret",
				refreshToken: "token",
			});
			assert.strictEqual(result.success, true);
		});

		test("should accept Graph provider", () => {
			const result = EmailProviderSchema.safeParse({
				type: "graph",
				clientId: "id",
				clientSecret: "secret",
				refreshToken: "token",
			});
			assert.strictEqual(result.success, true);
		});

		test("should accept IMAP provider", () => {
			const result = EmailProviderSchema.safeParse({
				type: "imap",
				user: "user",
				password: "pass",
			});
			assert.strictEqual(result.success, true);
		});

		test("should reject unknown provider type", () => {
			const result = EmailProviderSchema.safeParse({ type: "unknown", user: "user" });
			assert.strictEqual(result.success, false);
		});
	});

	describe("OpenaiProviderConfigSchema", () => {
		test("should default maxTokens to -1 (unlimited)", () => {
			const result = OpenaiProviderConfigSchema.safeParse({
				model: "gpt-4o",
				credentials: { apiKey: "sk-test" },
			});
			assert.strictEqual(result.success, true);
			assert.strictEqual(result.data.maxTokens, -1);
		});

		test("should accept maxTokens of -1", () => {
			const result = OpenaiProviderConfigSchema.safeParse({
				model: "gpt-4o",
				credentials: { apiKey: "sk-test" },
				maxTokens: -1,
			});
			assert.strictEqual(result.success, true);
			assert.strictEqual(result.data.maxTokens, -1);
		});

		test("should reject maxTokens below -1", () => {
			const result = OpenaiProviderConfigSchema.safeParse({
				model: "gpt-4o",
				credentials: { apiKey: "sk-test" },
				maxTokens: -2,
			});
			assert.strictEqual(result.success, false);
		});

		test("should default enabled to true", () => {
			const result = OpenaiProviderConfigSchema.safeParse({
				model: "gpt-4o",
				credentials: { apiKey: "sk-test" },
			});
			assert.strictEqual(result.success, true);
			assert.strictEqual(result.data.enabled, true);
		});

		test("should accept enabled false", () => {
			const result = OpenaiProviderConfigSchema.safeParse({
				model: "gpt-4o",
				credentials: { apiKey: "sk-test" },
				enabled: false,
			});
			assert.strictEqual(result.success, true);
			assert.strictEqual(result.data.enabled, false);
		});

		test("should reject non-boolean enabled", () => {
			const result = OpenaiProviderConfigSchema.safeParse({
				model: "gpt-4o",
				credentials: { apiKey: "sk-test" },
				enabled: "yes",
			});
			assert.strictEqual(result.success, false);
		});

		test("should default apiKey to the not-needed placeholder when credentials is absent", () => {
			// Local OpenAI-compatible servers (Ollama, vLLM, LiteLLM, LM Studio,
			// llama.cpp) require no API key; the schema substitutes a non-secret
			// placeholder so the resolved config always carries a value.
			const result = OpenaiProviderConfigSchema.safeParse({ model: "llama3.1" });
			assert.strictEqual(result.success, true);
			assert.strictEqual(result.data.credentials.apiKey, "not-needed");
		});

		test("should default apiKey to the not-needed placeholder when credentials is empty", () => {
			const result = OpenaiProviderConfigSchema.safeParse({
				model: "llama3.1",
				credentials: {},
			});
			assert.strictEqual(result.success, true);
			assert.strictEqual(result.data.credentials.apiKey, "not-needed");
		});

		test("should pass a real apiKey through untouched", () => {
			const result = OpenaiProviderConfigSchema.safeParse({
				model: "gpt-4o",
				credentials: { apiKey: "sk-real" },
			});
			assert.strictEqual(result.success, true);
			assert.strictEqual(result.data.credentials.apiKey, "sk-real");
		});
	});

	describe("CopilotProviderConfigSchema", () => {
		test("should validate a complete Copilot config without credentials", () => {
			const result = CopilotProviderConfigSchema.safeParse({
				type: "github-copilot",
				model: "gpt-4o",
				base_url: "https://api.githubcopilot.com",
			});
			assert.strictEqual(result.success, true);
		});

		test("should default enabled to true", () => {
			const result = CopilotProviderConfigSchema.safeParse({
				type: "github-copilot",
				model: "gpt-4o",
			});
			assert.strictEqual(result.success, true);
			assert.strictEqual(result.data.enabled, true);
		});

		test("should accept enabled false", () => {
			const result = CopilotProviderConfigSchema.safeParse({
				type: "github-copilot",
				model: "gpt-4o",
				enabled: false,
			});
			assert.strictEqual(result.success, true);
			assert.strictEqual(result.data.enabled, false);
		});

		test("should reject non-boolean enabled", () => {
			const result = CopilotProviderConfigSchema.safeParse({
				type: "github-copilot",
				model: "gpt-4o",
				enabled: "yes",
			});
			assert.strictEqual(result.success, false);
		});

		test("should reject missing model", () => {
			const result = CopilotProviderConfigSchema.safeParse({
				type: "github-copilot",
			});
			assert.strictEqual(result.success, false);
		});
	});

	describe("EmailConfigSchema", () => {
		test("should validate a complete email config", () => {
			const result = EmailConfigSchema.safeParse({
				provider: { type: "gmail", clientId: "id", clientSecret: "secret", refreshToken: "token" },
			});
			assert.strictEqual(result.success, true);
		});

		test("should accept minimal email config with defaults", () => {
			const result = EmailConfigSchema.safeParse({
				provider: { type: "imap", user: "user", password: "pass" },
			});
			assert.strictEqual(result.success, true);
		});

		test("should reject config with invalid provider", () => {
			const result = EmailConfigSchema.safeParse({
				provider: { type: "invalid" },
			});
			assert.strictEqual(result.success, false);
		});
	});
});
