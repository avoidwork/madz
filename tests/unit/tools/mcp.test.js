import { describe, it } from "node:test";
import assert from "node:assert";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mcpImpl, McpToolSchema, mcpTokensImpl } from "../../../src/tools/mcp/index.js";

describe("tools - mcp", () => {
	describe("McpToolSchema", () => {
		it("accepts action list without server", () => {
			const result = McpToolSchema.safeParse({ action: "list" });
			assert.strictEqual(result.success, true);
		});

		it("accepts action list with server", () => {
			const result = McpToolSchema.safeParse({ action: "list", server: "docs" });
			assert.strictEqual(result.success, true);
		});

		it("rejects action tokens without server", () => {
			const result = McpToolSchema.safeParse({ action: "tokens" });
			assert.strictEqual(result.success, false);
		});

		it("accepts action tokens with server", () => {
			const result = McpToolSchema.safeParse({ action: "tokens", server: "docs" });
			assert.strictEqual(result.success, true);
		});
	});

	describe("mcpListImpl", () => {
		it("returns an empty summary when no servers are configured", async () => {
			const result = await mcpImpl({ action: "list" }, { mcpConfig: {} });
			assert.deepStrictEqual(result, {});
		});

		it("returns an empty summary when mcpConfig is absent", async () => {
			const result = await mcpImpl({ action: "list" });
			assert.deepStrictEqual(result, {});
		});

		it("defaults to list when no action is provided", async () => {
			const result = await mcpImpl({}, { mcpConfig: {} });
			assert.deepStrictEqual(result, {});
		});

		it("enumerates configured servers with their connection details", async () => {
			const config = {
				docs: {
					transport: "http",
					url: "https://example.com/mcp",
					headers: { "X-Test": "1" },
					agents: ["search"],
				},
			};
			const result = await mcpImpl({ action: "list" }, { mcpConfig: config });
			assert.deepStrictEqual(result.docs.transport, "http");
			assert.deepStrictEqual(result.docs.url, "https://example.com/mcp");
			assert.deepStrictEqual(result.docs.headers, { "X-Test": "1" });
			assert.deepStrictEqual(result.docs.agents, ["search"]);
			assert.deepStrictEqual(result.docs.tools, []);
		});

		it("surfaces stdio command and args", async () => {
			const config = {
				local: { transport: "stdio", command: "npx", args: ["-y", "server"] },
			};
			const result = await mcpImpl({ action: "list" }, { mcpConfig: config });
			assert.deepStrictEqual(result.local.command, "npx");
			assert.deepStrictEqual(result.local.args, ["-y", "server"]);
		});

		it("filters to a single server by name", async () => {
			const config = {
				a: { transport: "stdio", command: "a" },
				b: { transport: "stdio", command: "b" },
			};
			const result = await mcpImpl({ action: "list", server: "b" }, { mcpConfig: config });
			assert.deepStrictEqual(Object.keys(result), ["b"]);
		});

		it("returns an empty result when the filter matches no server", async () => {
			const config = { a: { transport: "stdio", command: "a" } };
			const result = await mcpImpl({ action: "list", server: "nope" }, { mcpConfig: config });
			assert.deepStrictEqual(result, {});
		});

		it("lists all discovered tools regardless of server name prefix", async () => {
			const config = { docs: { transport: "http", url: "https://example.com/mcp" } };
			const adapter = {
				config: { servers: { docs: {} } },
				listTools: async () => [
					{ name: "docs_search" },
					{ name: "docs_read" },
					{ name: "other_tool" },
				],
			};
			const result = await mcpImpl(
				{ action: "list" },
				{ mcpConfig: config, mcpAdapters: [adapter] },
			);
			assert.deepStrictEqual(result.docs.tools, ["docs_search", "docs_read", "other_tool"]);
		});

		it("lists tools that are not prefixed with the server name", async () => {
			const config = { docs: { transport: "http", url: "https://example.com/mcp" } };
			const adapter = {
				config: { servers: { docs: {} } },
				listTools: async () => [{ name: "other_tool" }],
			};
			const result = await mcpImpl(
				{ action: "list" },
				{ mcpConfig: config, mcpAdapters: [adapter] },
			);
			assert.deepStrictEqual(result.docs.tools, ["other_tool"]);
		});

		it("returns an error field when no adapter is attached", async () => {
			const config = { docs: { transport: "http", url: "https://example.com/mcp" } };
			const result = await mcpImpl({ action: "list" }, { mcpConfig: config });
			assert.ok(result.docs.error);
		});

		it("returns a graceful error field when the adapter throws", async () => {
			const config = { docs: { transport: "http", url: "https://example.com/mcp" } };
			const adapter = {
				config: { servers: { docs: {} } },
				listTools: async () => {
					throw new Error("connection failed");
				},
			};
			const result = await mcpImpl(
				{ action: "list" },
				{ mcpConfig: config, mcpAdapters: [adapter] },
			);
			assert.deepStrictEqual(result.docs.error, "connection failed");
		});
	});

	describe("mcpTokensImpl", () => {
		it("reports a valid token for a server", async () => {
			const dir = mkdtempSync(join(tmpdir(), "mcp-tokens-"));
			const store = join(dir, "mcp_auth.json");
			writeFileSync(
				store,
				JSON.stringify({
					docs: {
						access_token: "tok-abc",
						token_type: "Bearer",
						refresh_token: "refresh-1",
						expires_at: Math.floor(Date.now() / 1000) + 3600,
					},
				}),
			);
			try {
				const result = await mcpTokensImpl({ server: "docs" }, { tokenStorePath: store });
				assert.strictEqual(result.present, true);
				assert.strictEqual(result.valid, true);
				assert.strictEqual(result.accessToken, "tok-abc");
				assert.strictEqual(result.hasRefreshToken, true);
				assert.ok(result.expiresAt);
			} finally {
				rmSync(dir, { recursive: true, force: true });
			}
		});

		it("reports no token entry when the server has no token", async () => {
			const dir = mkdtempSync(join(tmpdir(), "mcp-tokens-"));
			const store = join(dir, "mcp_auth.json");
			writeFileSync(store, JSON.stringify({ other: { access_token: "x" } }));
			try {
				const result = await mcpTokensImpl({ server: "docs" }, { tokenStorePath: store });
				assert.strictEqual(result.present, false);
				assert.strictEqual(result.valid, false);
				assert.strictEqual(result.accessToken, undefined);
			} finally {
				rmSync(dir, { recursive: true, force: true });
			}
		});

		it("reports an expired token as not valid", async () => {
			const dir = mkdtempSync(join(tmpdir(), "mcp-tokens-"));
			const store = join(dir, "mcp_auth.json");
			writeFileSync(
				store,
				JSON.stringify({
					docs: {
						access_token: "expired",
						expires_at: Math.floor(Date.now() / 1000) - 10,
					},
				}),
			);
			try {
				const result = await mcpTokensImpl({ server: "docs" }, { tokenStorePath: store });
				assert.strictEqual(result.present, true);
				assert.strictEqual(result.valid, false);
				assert.strictEqual(result.accessToken, "expired");
			} finally {
				rmSync(dir, { recursive: true, force: true });
			}
		});

		it("reports no token entry when the store is missing", async () => {
			const dir = mkdtempSync(join(tmpdir(), "mcp-tokens-"));
			const store = join(dir, "mcp_auth.json");
			try {
				const result = await mcpTokensImpl({ server: "docs" }, { tokenStorePath: store });
				assert.strictEqual(result.present, false);
				assert.strictEqual(result.valid, false);
			} finally {
				rmSync(dir, { recursive: true, force: true });
			}
		});

		it("reports no token entry when the store is malformed", async () => {
			const dir = mkdtempSync(join(tmpdir(), "mcp-tokens-"));
			const store = join(dir, "mcp_auth.json");
			writeFileSync(store, "not-json");
			try {
				const result = await mcpTokensImpl({ server: "docs" }, { tokenStorePath: store });
				assert.strictEqual(result.present, false);
				assert.strictEqual(result.valid, false);
			} finally {
				rmSync(dir, { recursive: true, force: true });
			}
		});
	});
});
