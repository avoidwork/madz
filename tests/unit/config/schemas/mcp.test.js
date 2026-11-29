import { test, describe } from "node:test";
import assert from "node:assert";
import { McpSchema } from "../../../../src/config/schemas/mcp.js";

describe("McpSchema", () => {
	describe("default", () => {
		test("should default to an empty map", () => {
			const result = McpSchema.safeParse({});
			assert.strictEqual(result.success, true);
			assert.deepStrictEqual(result.data, {});
		});

		test("should accept undefined and default to empty", () => {
			const result = McpSchema.safeParse(undefined);
			assert.strictEqual(result.success, true);
			assert.deepStrictEqual(result.data, {});
		});
	});

	describe("stdio transport", () => {
		test("should validate a complete stdio server", () => {
			const result = McpSchema.safeParse({
				"local-fs": {
					transport: "stdio",
					command: "npx",
					args: ["-y", "@modelcontextprotocol/server-filesystem", "/tmp"],
					env: { API_KEY: "secret" },
					agents: ["coding"],
				},
			});
			assert.strictEqual(result.success, true);
			assert.strictEqual(result.data["local-fs"].transport, "stdio");
			assert.strictEqual(result.data["local-fs"].command, "npx");
			assert.deepStrictEqual(result.data["local-fs"].args, [
				"-y",
				"@modelcontextprotocol/server-filesystem",
				"/tmp",
			]);
			assert.deepStrictEqual(result.data["local-fs"].env, { API_KEY: "secret" });
			assert.deepStrictEqual(result.data["local-fs"].agents, ["coding"]);
		});

		test("should default args to empty array", () => {
			const result = McpSchema.safeParse({
				"local-fs": { transport: "stdio", command: "npx" },
			});
			assert.strictEqual(result.success, true);
			assert.deepStrictEqual(result.data["local-fs"].args, []);
		});

		test("should reject stdio without command", () => {
			const result = McpSchema.safeParse({
				"local-fs": { transport: "stdio", args: ["-y"] },
			});
			assert.strictEqual(result.success, false);
		});

		test("should reject stdio with empty command", () => {
			const result = McpSchema.safeParse({
				"local-fs": { transport: "stdio", command: "" },
			});
			assert.strictEqual(result.success, false);
		});

		test("should reject stdio with nested env object", () => {
			// Regression test: stdio `env` must be a flat string -> string record.
			// A nested object (e.g. from a buggy env-var materialization) is rejected.
			const result = McpSchema.safeParse({
				"local-fs": {
					transport: "stdio",
					command: "npx",
					env: { api: { key: "secret" } },
				},
			});
			assert.strictEqual(result.success, false);
		});

		test("should accept stdio with flat env record", () => {
			const result = McpSchema.safeParse({
				"local-fs": {
					transport: "stdio",
					command: "npx",
					env: { API_KEY: "secret" },
				},
			});
			assert.strictEqual(result.success, true);
			assert.deepStrictEqual(result.data["local-fs"].env, { API_KEY: "secret" });
		});

		test("should reject stdio with headers", () => {
			const result = McpSchema.safeParse({
				"local-fs": {
					transport: "stdio",
					command: "npx",
					headers: { Authorization: "Bearer token" },
				},
			});
			assert.strictEqual(result.success, false);
		});
	});

	describe("http transport", () => {
		test("should validate a complete http server", () => {
			const result = McpSchema.safeParse({
				docs: {
					transport: "http",
					url: "https://docs.langchain.com/mcp",
					agents: ["search", "research"],
				},
			});
			assert.strictEqual(result.success, true);
			assert.strictEqual(result.data.docs.transport, "http");
			assert.strictEqual(result.data.docs.url, "https://docs.langchain.com/mcp");
			assert.deepStrictEqual(result.data.docs.agents, ["search", "research"]);
		});

		test("should reject http without url", () => {
			const result = McpSchema.safeParse({
				docs: { transport: "http" },
			});
			assert.strictEqual(result.success, false);
		});

		test("should reject http with invalid url", () => {
			const result = McpSchema.safeParse({
				docs: { transport: "http", url: "not-a-url" },
			});
			assert.strictEqual(result.success, false);
		});

		test("should accept http with headers and authProvider", () => {
			const result = McpSchema.safeParse({
				docs: {
					transport: "http",
					url: "https://base44.com/mcp",
					headers: { Authorization: "Bearer token" },
					authProvider: { clientId: "client" },
				},
			});
			assert.strictEqual(result.success, true);
			assert.deepStrictEqual(result.data.docs.headers, {
				Authorization: "Bearer token",
			});
			assert.deepStrictEqual(result.data.docs.authProvider, { clientId: "client" });
		});

		test("should accept authProvider with callbackHost and callbackPort", () => {
			const result = McpSchema.safeParse({
				docs: {
					transport: "http",
					url: "https://base44.com/mcp",
					authProvider: {
						clientId: "client",
						callbackHost: "0.0.0.0",
						callbackPort: 2243,
					},
				},
			});
			assert.strictEqual(result.success, true);
			assert.deepStrictEqual(result.data.docs.authProvider, {
				clientId: "client",
				callbackHost: "0.0.0.0",
				callbackPort: 2243,
			});
		});

		test("should reject http with non-string header value", () => {
			const result = McpSchema.safeParse({
				docs: {
					transport: "http",
					url: "https://base44.com/mcp",
					headers: { Authorization: { nested: "x" } },
				},
			});
			assert.strictEqual(result.success, false);
		});
	});

	describe("sse transport", () => {
		test("should validate a complete sse server", () => {
			const result = McpSchema.safeParse({
				legacy: {
					transport: "sse",
					url: "https://example.com/mcp",
				},
			});
			assert.strictEqual(result.success, true);
			assert.strictEqual(result.data.legacy.transport, "sse");
			assert.strictEqual(result.data.legacy.url, "https://example.com/mcp");
		});

		test("should reject sse without url", () => {
			const result = McpSchema.safeParse({
				legacy: { transport: "sse" },
			});
			assert.strictEqual(result.success, false);
		});

		test("should accept sse with headers and authProvider", () => {
			const result = McpSchema.safeParse({
				legacy: {
					transport: "sse",
					url: "https://base44.com/mcp",
					headers: { Authorization: "Bearer token" },
					authProvider: { clientId: "client" },
				},
			});
			assert.strictEqual(result.success, true);
			assert.deepStrictEqual(result.data.legacy.headers, {
				Authorization: "Bearer token",
			});
			assert.deepStrictEqual(result.data.legacy.authProvider, { clientId: "client" });
		});
	});

	describe("transport discrimination", () => {
		test("should reject unknown transport", () => {
			const result = McpSchema.safeParse({
				bad: { transport: "websocket", url: "https://example.com" },
			});
			assert.strictEqual(result.success, false);
		});

		test("should reject stdio with url (wrong fields for transport)", () => {
			const result = McpSchema.safeParse({
				bad: { transport: "stdio", url: "https://example.com" },
			});
			assert.strictEqual(result.success, false);
		});

		test("should reject http with command (wrong fields for transport)", () => {
			const result = McpSchema.safeParse({
				bad: { transport: "http", command: "npx" },
			});
			assert.strictEqual(result.success, false);
		});
	});

	describe("strict mode", () => {
		test("should reject unknown keys on a server", () => {
			const result = McpSchema.safeParse({
				docs: { transport: "http", url: "https://example.com", bogus: "x" },
			});
			assert.strictEqual(result.success, false);
		});
	});
});
