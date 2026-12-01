import { describe, it, mock } from "node:test";
import assert from "node:assert";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	mcpImpl,
	McpToolSchema,
	mcpTokensImpl,
	mcpEndpointsImpl,
	mcpAuthImpl,
	mcpStatusImpl,
} from "../../../src/tools/mcp/index.js";
import { createAuthProvider } from "../../../src/mcp/authProvider.js";
import { getPollInFlight } from "../../../src/mcp/authPoll.js";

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

		it("rejects action endpoints without server", () => {
			const result = McpToolSchema.safeParse({ action: "endpoints" });
			assert.strictEqual(result.success, false);
		});

		it("accepts action endpoints with server", () => {
			const result = McpToolSchema.safeParse({ action: "endpoints", server: "docs" });
			assert.strictEqual(result.success, true);
		});

		it("rejects action auth without server", () => {
			const result = McpToolSchema.safeParse({ action: "auth" });
			assert.strictEqual(result.success, false);
		});

		it("accepts action auth with server", () => {
			const result = McpToolSchema.safeParse({ action: "auth", server: "docs" });
			assert.strictEqual(result.success, true);
		});

		it("accepts action auth with an authorization code", () => {
			const result = McpToolSchema.safeParse({ action: "auth", server: "docs", code: "abc123" });
			assert.strictEqual(result.success, true);
		});

		it("rejects action status without server", () => {
			const result = McpToolSchema.safeParse({ action: "status" });
			assert.strictEqual(result.success, false);
		});

		it("accepts action status with server", () => {
			const result = McpToolSchema.safeParse({ action: "status", server: "docs" });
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

	describe("mcpEndpointsImpl", () => {
		it("resolves endpoints from RFC 8414 discovery", async () => {
			const config = { docs: { transport: "http", url: "https://example.com/mcp" } };
			const fetchMock = mock.method(globalThis, "fetch", async () => ({
				ok: true,
				json: async () => ({
					authorization_endpoint: "https://example.com/authorize",
					token_endpoint: "https://example.com/token",
				}),
			}));
			try {
				const result = await mcpEndpointsImpl({ server: "docs" }, { mcpConfig: config });
				assert.strictEqual(result.authorizationEndpoint, "https://example.com/authorize");
				assert.strictEqual(result.tokenEndpoint, "https://example.com/token");
			} finally {
				fetchMock.mock.restore();
			}
		});

		it("falls back to OIDC discovery when RFC 8414 is absent", async () => {
			const config = { docs: { transport: "http", url: "https://example.com/mcp" } };
			let calls = 0;
			const fetchMock = mock.method(globalThis, "fetch", async () => {
				calls += 1;
				if (calls === 1) {
					return { ok: false, status: 404, statusText: "Not Found", json: async () => ({}) };
				}
				return {
					ok: true,
					json: async () => ({
						authorization_endpoint: "https://example.com/oidc/authorize",
						token_endpoint: "https://example.com/oidc/token",
					}),
				};
			});
			try {
				const result = await mcpEndpointsImpl({ server: "docs" }, { mcpConfig: config });
				assert.strictEqual(result.authorizationEndpoint, "https://example.com/oidc/authorize");
				assert.strictEqual(result.tokenEndpoint, "https://example.com/oidc/token");
			} finally {
				fetchMock.mock.restore();
			}
		});

		it("returns an error for an unknown server", async () => {
			const result = await mcpEndpointsImpl({ server: "nope" }, { mcpConfig: {} });
			assert.ok(result.error);
		});

		it("returns an error when the server has no URL", async () => {
			const config = { local: { transport: "stdio", command: "npx" } };
			const result = await mcpEndpointsImpl({ server: "local" }, { mcpConfig: config });
			assert.ok(result.error);
		});

		it("returns a graceful error when the discovery response is malformed", async () => {
			const config = { docs: { transport: "http", url: "https://example.com/mcp" } };
			const fetchMock = mock.method(globalThis, "fetch", async () => ({
				ok: true,
				json: async () => ({ authorization_endpoint: "not-a-url" }),
			}));
			try {
				const result = await mcpEndpointsImpl({ server: "docs" }, { mcpConfig: config });
				assert.ok(result.error);
			} finally {
				fetchMock.mock.restore();
			}
		});
	});

	describe("mcpAuthImpl", () => {
		it("reports authenticated when a valid token already exists", async () => {
			const provider = {
				options: { authorizationServer: "https://example.com" },
				tokens: () => ({ access_token: "tok", expires_at: Date.now() / 1000 + 3600 }),
				_isExpired: () => false,
			};
			const result = await mcpAuthImpl({ server: "docs" }, { mcpProviders: { docs: provider } });
			assert.strictEqual(result.status, "authenticated");
		});

		it("refreshes an expired token when a refresh token is present", async () => {
			const provider = {
				options: { authorizationServer: "https://example.com" },
				tokens: () => ({
					access_token: "expired",
					refresh_token: "refresh",
					expires_at: Date.now() / 1000 - 10,
				}),
				_isExpired: () => true,
				refreshTokens: async () => true,
			};
			const result = await mcpAuthImpl({ server: "docs" }, { mcpProviders: { docs: provider } });
			assert.strictEqual(result.status, "authenticated");
		});

		it("runs the flow when no valid token exists", async () => {
			let redirected = false;
			const provider = {
				options: {
					authorizationServer: "https://example.com",
					clientId: "client",
					serverUrl: "https://example.com",
				},
				tokens: () => undefined,
				_isExpired: () => true,
				refreshTokens: async () => false,
				authorizationUrl: () => "https://example.com/authorize?client_id=client&code_challenge=abc",
			};
			const authFn = async () => {
				redirected = true;
				return "REDIRECT";
			};
			const result = await mcpAuthImpl(
				{ server: "docs" },
				{ mcpProviders: { docs: provider }, authFn },
			);
			assert.strictEqual(redirected, true);
			assert.strictEqual(result.status, "authorization-required");
			assert.strictEqual(
				result.authorizationUrl,
				"https://example.com/authorize?client_id=client&code_challenge=abc",
			);
		});

		it("reports authenticated when the flow persists tokens", async () => {
			const provider = {
				options: {
					authorizationServer: "https://example.com",
					clientId: "client",
					serverUrl: "https://example.com",
				},
				tokens: () => undefined,
				_isExpired: () => true,
				refreshTokens: async () => false,
			};
			const authFn = async () => "AUTHORIZED";
			const result = await mcpAuthImpl(
				{ server: "docs" },
				{ mcpProviders: { docs: provider }, authFn },
			);
			assert.strictEqual(result.status, "authenticated");
		});

		it("exchanges a supplied authorization code and reports authenticated", async () => {
			let stopped = false;
			const provider = {
				options: {
					authorizationServer: "https://example.com",
					clientId: "client",
					serverUrl: "https://example.com",
				},
				tokens: () => undefined,
				_isExpired: () => true,
				refreshTokens: async () => false,
				_stopCallbackServer: async () => {
					stopped = true;
				},
			};
			let captured;
			const authFn = async (prov, opts) => {
				captured = opts;
				return "AUTHORIZED";
			};
			const result = await mcpAuthImpl(
				{ server: "docs", code: "auth-code-123" },
				{ mcpProviders: { docs: provider }, authFn },
			);
			assert.strictEqual(captured.authorizationCode, "auth-code-123");
			assert.strictEqual(captured.serverUrl, "https://example.com");
			assert.strictEqual(result.status, "authenticated");
			assert.strictEqual(stopped, true);
		});

		it("consumes a captured callback code from the response store and exchanges it without a paste-back prompt", async () => {
			// Use a real provider with a real callback server so the captured code
			// is written to the response store and read back by `mcpAuthImpl` via
			// `readResponseStore()`, exercising the disconnected-store fix.
			const provider = await createAuthProvider({ flow: "browser", callbackPort: 0 });
			await provider._startCallbackServer();
			const port = provider._callbackServer.address().port;
			const state = provider.state();
			await fetch(`http://localhost:${port}/callback?code=captured-code-456&state=${state}`);

			let stopped = false;
			// Preserve the real stop behavior so the server is actually closed.
			const originalStop = provider._stopCallbackServer;
			provider._stopCallbackServer = async () => {
				stopped = true;
				await originalStop.call(provider);
			};

			let captured;
			const authFn = async (prov, opts) => {
				captured = opts;
				return "AUTHORIZED";
			};
			const result = await mcpAuthImpl(
				{ server: "docs" },
				{ mcpProviders: { docs: provider }, authFn },
			);
			assert.strictEqual(captured.authorizationCode, "captured-code-456");
			assert.strictEqual(result.status, "authenticated");
			assert.strictEqual(stopped, true);
			await provider._stopCallbackServer();
		});

		it("reports authorization-required when the code exchange does not authorize", async () => {
			const provider = {
				options: {
					authorizationServer: "https://example.com",
					clientId: "client",
					serverUrl: "https://example.com",
				},
				tokens: () => undefined,
				_isExpired: () => true,
				refreshTokens: async () => false,
			};
			const authFn = async () => "REDIRECT";
			const result = await mcpAuthImpl(
				{ server: "docs", code: "auth-code-123" },
				{ mcpProviders: { docs: provider }, authFn },
			);
			assert.strictEqual(result.status, "authorization-required");
		});

		it("reuses the pending authorization URL without re-running the flow", async () => {
			let authCalls = 0;
			const provider = {
				options: { authorizationServer: "https://example.com", clientId: "client" },
				tokens: () => undefined,
				_isExpired: () => true,
				refreshTokens: async () => false,
				isAuthorizationPending: () => true,
				authorizationUrl: () => "https://example.com/authorize?client_id=client&code_challenge=abc",
			};
			const authFn = async () => {
				authCalls += 1;
				return "REDIRECT";
			};
			const result = await mcpAuthImpl(
				{ server: "docs" },
				{ mcpProviders: { docs: provider }, authFn },
			);
			assert.strictEqual(authCalls, 0);
			assert.strictEqual(result.status, "authorization-required");
			assert.strictEqual(
				result.authorizationUrl,
				"https://example.com/authorize?client_id=client&code_challenge=abc",
			);
		});

		it("starts a background poll that exchanges the callback code without a second auth call", async () => {
			const provider = await createAuthProvider({ flow: "browser", callbackPort: 0 });
			provider.options.serverUrl = "https://example.com/mcp";
			// First `auth` call: the SDK `auth` stand-in captures the URL the
			// way `redirectToAuthorization` does, by starting the callback server.
			let exchanged;
			const authFn = async (prov, opts) => {
				if (opts.authorizationCode === undefined) {
					prov.saveCodeVerifier("verifier");
					await prov.redirectToAuthorization(new URL("https://example.com/authorize"));
					return "REDIRECT";
				}
				exchanged = opts.authorizationCode;
				return "AUTHORIZED";
			};
			const pollOptions = { pollIntervalMs: 0, pollSafetyMs: 0 };

			const first = await mcpAuthImpl(
				{ server: "docs" },
				{ mcpProviders: { docs: provider }, authFn, pollOptions },
			);
			assert.strictEqual(first.status, "authorization-required");
			const inFlight = getPollInFlight(provider);
			assert.ok(inFlight, "a poll should be running after the first auth call");

			// The browser step: only the callback is hit, `auth` is NOT called again.
			const port = provider._callbackServer.address().port;
			await fetch(`http://localhost:${port}/callback?code=polled-456&state=${provider.state()}`);

			assert.deepStrictEqual(await inFlight, { ok: true });
			assert.strictEqual(exchanged, "polled-456");
			assert.strictEqual(provider._callbackServer, undefined);
		});

		it("returns an error when no provider is available", async () => {
			const result = await mcpAuthImpl({ server: "docs" }, { mcpProviders: {} });
			assert.ok(result.error);
		});

		it("returns a graceful error when the server has no URL", async () => {
			let authCalled = false;
			const provider = {
				options: { clientId: "client" },
				tokens: () => undefined,
				_isExpired: () => true,
				refreshTokens: async () => false,
			};
			const authFn = async () => {
				authCalled = true;
				return "REDIRECT";
			};
			const result = await mcpAuthImpl(
				{ server: "docs" },
				{ mcpProviders: { docs: provider }, authFn },
			);
			assert.strictEqual(authCalled, false);
			assert.strictEqual(result.status, "error");
			assert.match(result.message, /no URL/i);
		});
	});

	describe("mcpStatusImpl", () => {
		it("reports authenticated state for a valid token", async () => {
			const dir = mkdtempSync(join(tmpdir(), "mcp-status-"));
			const store = join(dir, "mcp_auth.json");
			writeFileSync(
				store,
				JSON.stringify({
					docs: { access_token: "tok", expires_at: Math.floor(Date.now() / 1000) + 3600 },
				}),
			);
			try {
				const result = await mcpStatusImpl({ server: "docs" }, { tokenStorePath: store });
				assert.strictEqual(result.present, true);
				assert.strictEqual(result.valid, true);
				assert.strictEqual(result.flowState, "authenticated");
			} finally {
				rmSync(dir, { recursive: true, force: true });
			}
		});

		it("reports expired state for an expired token", async () => {
			const dir = mkdtempSync(join(tmpdir(), "mcp-status-"));
			const store = join(dir, "mcp_auth.json");
			writeFileSync(
				store,
				JSON.stringify({
					docs: { access_token: "expired", expires_at: Math.floor(Date.now() / 1000) - 10 },
				}),
			);
			try {
				const result = await mcpStatusImpl({ server: "docs" }, { tokenStorePath: store });
				assert.strictEqual(result.present, true);
				assert.strictEqual(result.valid, false);
				assert.strictEqual(result.flowState, "expired");
			} finally {
				rmSync(dir, { recursive: true, force: true });
			}
		});

		it("reports no-token state when no token exists", async () => {
			const dir = mkdtempSync(join(tmpdir(), "mcp-status-"));
			const store = join(dir, "mcp_auth.json");
			writeFileSync(store, JSON.stringify({ other: { access_token: "x" } }));
			try {
				const result = await mcpStatusImpl({ server: "docs" }, { tokenStorePath: store });
				assert.strictEqual(result.present, false);
				assert.strictEqual(result.valid, false);
				assert.strictEqual(result.flowState, "no-token");
			} finally {
				rmSync(dir, { recursive: true, force: true });
			}
		});
	});
});
