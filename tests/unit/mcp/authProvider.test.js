import { test, describe } from "node:test";
import assert from "node:assert";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	LangChainOAuthClientProvider,
	createAuthProvider,
	readResponseStore,
} from "../../../src/mcp/authProvider.js";

describe("LangChainOAuthClientProvider", () => {
	describe("construction", () => {
		test("creates a provider from config", async () => {
			const provider = await createAuthProvider({
				clientId: "my-client",
				scopes: ["app:mcp", "offline"],
			});
			assert.ok(provider instanceof LangChainOAuthClientProvider);
		});

		test("exposes a non-interactive redirectUrl by default", async () => {
			const provider = await createAuthProvider({});
			assert.strictEqual(provider.redirectUrl, undefined);
		});

		test("exposes a callback redirectUrl for the browser flow", async () => {
			const provider = await createAuthProvider({ flow: "browser", callbackPort: 4567 });
			assert.strictEqual(provider.redirectUrl, "http://localhost:4567/callback");
		});

		test("exposes client metadata with scopes", async () => {
			const provider = await createAuthProvider({
				clientId: "my-client",
				scopes: ["app:mcp", "offline"],
			});
			assert.deepStrictEqual(provider.clientMetadata, {
				redirect_uris: [],
				client_name: "my-client",
				scope: "app:mcp offline",
			});
		});

		test("includes the callback URI in client metadata for the browser flow", async () => {
			const provider = await createAuthProvider({
				flow: "browser",
				callbackPort: 4567,
				clientId: "my-client",
			});
			assert.deepStrictEqual(provider.clientMetadata, {
				redirect_uris: ["http://localhost:4567/callback"],
				client_name: "my-client",
			});
		});

		test("omits scope from client metadata when no scopes are set", async () => {
			const provider = await createAuthProvider({ clientId: "my-client" });
			assert.deepStrictEqual(provider.clientMetadata, {
				redirect_uris: [],
				client_name: "my-client",
			});
		});
	});

	describe("client information", () => {
		test("returns undefined before registration", async () => {
			const provider = await createAuthProvider({});
			assert.strictEqual(provider.clientInformation(), undefined);
		});

		test("stores and returns client information", async () => {
			const provider = await createAuthProvider({});
			await provider.saveClientInformation({ client_id: "registered" });
			assert.deepStrictEqual(provider.clientInformation(), { client_id: "registered" });
		});

		test("persists client information to the token store keyed by server name", async () => {
			const dir = await mkdtemp(join(tmpdir(), "mcp-auth-"));
			const store = join(dir, "mcp_auth.json");
			const provider = await createAuthProvider({ tokenStorePath: store, serverName: "base44" });
			await provider.saveClientInformation({
				client_id: "registered",
				token_endpoint_auth_method: "none",
			});
			const data = JSON.parse(await readFile(store, "utf-8"));
			assert.deepStrictEqual(data, {
				base44: {
					clientInformation: { client_id: "registered", token_endpoint_auth_method: "none" },
				},
			});
			await rm(dir, { recursive: true, force: true });
		});

		test("loads persisted client information on a fresh provider instance (restart)", async () => {
			const dir = await mkdtemp(join(tmpdir(), "mcp-auth-"));
			const store = join(dir, "mcp_auth.json");
			const provider = await createAuthProvider({ tokenStorePath: store, serverName: "base44" });
			await provider.saveClientInformation({
				client_id: "registered",
				token_endpoint_auth_method: "none",
			});
			// Simulate a restart: construct a fresh provider for the same server.
			const second = await createAuthProvider({ tokenStorePath: store, serverName: "base44" });
			assert.deepStrictEqual(second.clientInformation(), {
				client_id: "registered",
				token_endpoint_auth_method: "none",
			});
			await rm(dir, { recursive: true, force: true });
		});
	});

	describe("tokens", () => {
		test("returns undefined before authorization", async () => {
			const dir = mkdtempSync(join(tmpdir(), "mcp-auth-"));
			const store = join(dir, "mcp_auth.json");
			const provider = await createAuthProvider({ tokenStorePath: store });
			assert.strictEqual(provider.tokens(), undefined);
			rmSync(dir, { recursive: true, force: true });
		});

		test("stores and returns tokens", async () => {
			const dir = await mkdtemp(join(tmpdir(), "mcp-auth-"));
			const store = join(dir, "mcp_auth.json");
			const provider = await createAuthProvider({ tokenStorePath: store });
			await provider.saveTokens({ access_token: "abc", token_type: "Bearer" });
			assert.deepStrictEqual(provider.tokens(), {
				access_token: "abc",
				token_type: "Bearer",
			});
			await rm(dir, { recursive: true, force: true });
		});
	});

	describe("token persistence", () => {
		test("writes tokens to disk on save", async () => {
			const dir = await mkdtemp(join(tmpdir(), "mcp-auth-"));
			const store = join(dir, "mcp_auth.json");
			const provider = await createAuthProvider({ tokenStorePath: store });
			await provider.saveTokens({ access_token: "abc", token_type: "Bearer" });
			const data = JSON.parse(await readFile(store, "utf-8"));
			assert.deepStrictEqual(data, { access_token: "abc", token_type: "Bearer" });
			await rm(dir, { recursive: true, force: true });
		});

		test("loads persisted tokens on a new provider instance", async () => {
			const dir = await mkdtemp(join(tmpdir(), "mcp-auth-"));
			const store = join(dir, "mcp_auth.json");
			writeFileSync(
				store,
				JSON.stringify({
					base44: { access_token: "abc", token_type: "Bearer" },
				}),
			);
			const second = await createAuthProvider({ tokenStorePath: store, serverName: "base44" });
			assert.deepStrictEqual(second.tokens(), { access_token: "abc", token_type: "Bearer" });
			await rm(dir, { recursive: true, force: true });
		});

		test("handles a missing token file gracefully", async () => {
			const dir = mkdtempSync(join(tmpdir(), "mcp-auth-"));
			const store = join(dir, "mcp_auth.json");
			const provider = await createAuthProvider({ tokenStorePath: store });
			assert.strictEqual(provider.tokens(), undefined);
			rmSync(dir, { recursive: true, force: true });
		});

		test("handles a corrupt token file gracefully", async () => {
			const dir = mkdtempSync(join(tmpdir(), "mcp-auth-"));
			const store = join(dir, "mcp_auth.json");
			writeFileSync(store, "{not valid json");
			const provider = await createAuthProvider({ tokenStorePath: store });
			assert.strictEqual(provider.tokens(), undefined);
			rmSync(dir, { recursive: true, force: true });
		});

		test("extracts the per-service token entry when a server name is set", async () => {
			const dir = mkdtempSync(join(tmpdir(), "mcp-auth-"));
			const store = join(dir, "mcp_auth.json");
			writeFileSync(
				store,
				JSON.stringify({
					base44: { access_token: "tok-abc", token_type: "Bearer" },
					issuer: "https://app.base44.com",
				}),
			);
			const provider = await createAuthProvider({ tokenStorePath: store, serverName: "base44" });
			assert.deepStrictEqual(provider.tokens(), {
				access_token: "tok-abc",
				token_type: "Bearer",
			});
			rmSync(dir, { recursive: true, force: true });
		});

		test("assigns null when a server name is set but has no matching entry", async () => {
			const dir = mkdtempSync(join(tmpdir(), "mcp-auth-"));
			const store = join(dir, "mcp_auth.json");
			writeFileSync(
				store,
				JSON.stringify({
					base44: { access_token: "tok-abc", token_type: "Bearer" },
				}),
			);
			const provider = await createAuthProvider({ tokenStorePath: store, serverName: "other" });
			assert.strictEqual(provider.tokens(), null);
			rmSync(dir, { recursive: true, force: true });
		});
	});

	describe("PKCE code verifier", () => {
		test("returns empty string before a verifier is saved", async () => {
			const provider = await createAuthProvider({});
			assert.strictEqual(provider.codeVerifier(), "");
		});

		test("stores and returns the code verifier", async () => {
			const provider = await createAuthProvider({});
			provider.saveCodeVerifier("verifier");
			assert.strictEqual(provider.codeVerifier(), "verifier");
		});
	});

	describe("redirectToAuthorization", () => {
		test("prints the authorization URL directly in the browser flow without pausing the graph", async () => {
			const provider = await createAuthProvider({ flow: "browser", callbackPort: 0 });
			// The flow no longer routes through the clarify/interrupt bridge, so
			// it must not depend on graph config and must start the callback
			// server to capture the code for the token exchange.
			await provider.redirectToAuthorization(new URL("https://app.base44.com/authorize"));
			assert.ok(provider._callbackServer, "callback server is started to capture the code");
			assert.ok(!provider.tokens(), "no tokens are stored by starting the flow");
			await provider._stopCallbackServer();
		});

		test("captures the authorization URL so the caller can surface it", async () => {
			const provider = await createAuthProvider({ flow: "browser", callbackPort: 0 });
			assert.strictEqual(provider.authorizationUrl(), undefined);
			await provider.redirectToAuthorization(new URL("https://app.base44.com/authorize"));
			assert.strictEqual(provider.authorizationUrl(), "https://app.base44.com/authorize");
			await provider._stopCallbackServer();
		});

		test("reports a pending flow only while the callback server is listening and a verifier exists", async () => {
			const provider = await createAuthProvider({ flow: "browser", callbackPort: 0 });
			assert.strictEqual(provider.isAuthorizationPending(), false);
			provider.saveCodeVerifier("verifier");
			// A verifier alone is not enough — the callback server must be up.
			assert.strictEqual(provider.isAuthorizationPending(), false);
			await provider.redirectToAuthorization(new URL("https://app.base44.com/authorize"));
			assert.strictEqual(provider.isAuthorizationPending(), true);
			await provider._stopCallbackServer();
			assert.strictEqual(provider.isAuthorizationPending(), false);
		});
		test("stores a token when authenticate completes immediately", async () => {
			const dir = await mkdtemp(join(tmpdir(), "mcp-auth-"));
			const store = join(dir, "mcp_auth.json");
			const provider = await createAuthProvider({
				provider: "mcp",
				scopes: ["app:mcp"],
				userId: "user-1",
				tokenStorePath: store,
			});
			// Stub the LangChain Auth client to avoid network calls.
			provider._client = {
				authenticate: async () => ({ status: "completed", token: "tok-123" }),
			};
			await provider.redirectToAuthorization(new URL("https://app.base44.com/authorize"));
			assert.deepStrictEqual(provider.tokens(), {
				access_token: "tok-123",
				token_type: "Bearer",
			});
			// Tokens are persisted to disk through saveTokens().
			const data = JSON.parse(await readFile(store, "utf-8"));
			assert.deepStrictEqual(data, { access_token: "tok-123", token_type: "Bearer" });
			await rm(dir, { recursive: true, force: true });
		});

		test("polls for a token when authenticate returns a pending authId", async () => {
			const dir = await mkdtemp(join(tmpdir(), "mcp-auth-"));
			const store = join(dir, "mcp_auth.json");
			const provider = await createAuthProvider({
				provider: "mcp",
				scopes: ["app:mcp"],
				userId: "user-1",
				tokenStorePath: store,
			});
			provider._client = {
				authenticate: async () => ({ status: "pending", authId: "auth-1" }),
				waitForCompletion: async () => ({ status: "completed", token: "tok-456" }),
			};
			await provider.redirectToAuthorization(new URL("https://app.base44.com/authorize"));
			assert.deepStrictEqual(provider.tokens(), {
				access_token: "tok-456",
				token_type: "Bearer",
			});
			// Tokens are persisted to disk through saveTokens().
			const data = JSON.parse(await readFile(store, "utf-8"));
			assert.deepStrictEqual(data, { access_token: "tok-456", token_type: "Bearer" });
			await rm(dir, { recursive: true, force: true });
		});
	});

	describe("refreshTokens", () => {
		test("refreshes an expired access token and persists the rotated tokens", async () => {
			const dir = await mkdtemp(join(tmpdir(), "mcp-auth-"));
			const store = join(dir, "mcp_auth.json");
			const provider = await createAuthProvider({
				tokenEndpoint: "https://app.base44.com/token",
				clientId: "my-client",
				tokenStorePath: store,
			});
			await provider.saveTokens({
				access_token: "expired",
				token_type: "Bearer",
				refresh_token: "refresh-1",
				expires_at: Math.floor(Date.now() / 1000) - 10,
			});
			// Stub fetch to avoid a real network call.
			const originalFetch = globalThis.fetch;
			globalThis.fetch = async () => ({
				ok: true,
				json: async () => ({
					access_token: "new-token",
					token_type: "Bearer",
					refresh_token: "refresh-2",
					expires_in: 3600,
				}),
			});
			try {
				const refreshed = await provider.refreshTokens();
				assert.strictEqual(refreshed, true);
				assert.strictEqual(provider.tokens().access_token, "new-token");
				assert.strictEqual(provider.tokens().refresh_token, "refresh-2");
				const data = JSON.parse(await readFile(store, "utf-8"));
				assert.strictEqual(data.access_token, "new-token");
				assert.strictEqual(data.refresh_token, "refresh-2");
			} finally {
				globalThis.fetch = originalFetch;
				await rm(dir, { recursive: true, force: true });
			}
		});

		test("does not refresh when no refresh_token is present", async () => {
			const dir = await mkdtemp(join(tmpdir(), "mcp-auth-"));
			const store = join(dir, "mcp_auth.json");
			const provider = await createAuthProvider({
				tokenEndpoint: "https://app.base44.com/token",
				tokenStorePath: store,
			});
			await provider.saveTokens({
				access_token: "expired",
				token_type: "Bearer",
				expires_at: Math.floor(Date.now() / 1000) - 10,
			});
			const refreshed = await provider.refreshTokens();
			assert.strictEqual(refreshed, false);
			await rm(dir, { recursive: true, force: true });
		});

		test("sends client_secret_basic via an Authorization header when the server requires it", async () => {
			const dir = await mkdtemp(join(tmpdir(), "mcp-auth-"));
			const store = join(dir, "mcp_auth.json");
			const provider = await createAuthProvider({
				tokenEndpoint: "https://app.base44.com/token",
				clientId: "my-client",
				clientSecret: "my-secret",
				tokenStorePath: store,
			});
			await provider.saveTokens({
				access_token: "expired",
				token_type: "Bearer",
				refresh_token: "refresh-1",
				expires_at: Math.floor(Date.now() / 1000) - 10,
			});
			let captured;
			const originalFetch = globalThis.fetch;
			globalThis.fetch = async (url, init) => {
				captured = { url, init };
				return {
					ok: true,
					json: async () => ({ access_token: "new-token", token_type: "Bearer" }),
				};
			};
			try {
				const refreshed = await provider.refreshTokens();
				assert.strictEqual(refreshed, true);
				assert.strictEqual(
					captured.init.headers.Authorization,
					`Basic ${btoa("my-client:my-secret")}`,
				);
				assert.ok(!captured.init.body.get("client_secret"));
				assert.strictEqual(captured.init.body.get("client_id"), null);
			} finally {
				globalThis.fetch = originalFetch;
				await rm(dir, { recursive: true, force: true });
			}
		});

		test("sends client_secret_post credentials in the body when the server requires it", async () => {
			const dir = await mkdtemp(join(tmpdir(), "mcp-auth-"));
			const store = join(dir, "mcp_auth.json");
			const provider = await createAuthProvider({
				tokenEndpoint: "https://app.base44.com/token",
				clientId: "my-client",
				clientSecret: "my-secret",
				tokenStorePath: store,
			});
			// Force client_secret_post via the dynamic-registration hint.
			provider.saveClientInformation({
				client_id: "my-client",
				client_secret: "my-secret",
				token_endpoint_auth_method: "client_secret_post",
				token_endpoint_auth_methods_supported: ["client_secret_post"],
			});
			await provider.saveTokens({
				access_token: "expired",
				token_type: "Bearer",
				refresh_token: "refresh-1",
				expires_at: Math.floor(Date.now() / 1000) - 10,
			});
			let captured;
			const originalFetch = globalThis.fetch;
			globalThis.fetch = async (url, init) => {
				captured = { url, init };
				return {
					ok: true,
					json: async () => ({ access_token: "new-token", token_type: "Bearer" }),
				};
			};
			try {
				const refreshed = await provider.refreshTokens();
				assert.strictEqual(refreshed, true);
				assert.strictEqual(captured.init.headers.Authorization, undefined);
				assert.strictEqual(captured.init.body.get("client_id"), "my-client");
				assert.strictEqual(captured.init.body.get("client_secret"), "my-secret");
			} finally {
				globalThis.fetch = originalFetch;
				await rm(dir, { recursive: true, force: true });
			}
		});
	});

	describe("browser flow callback server", () => {
		test("starts a callback server and captures a code with matching state", async () => {
			const provider = await createAuthProvider({ flow: "browser", callbackPort: 0 });
			await provider._startCallbackServer();
			const port = provider._callbackServer.address().port;
			const state = provider.state();
			const res = await fetch(`http://localhost:${port}/callback?code=abc123&state=${state}`);
			assert.strictEqual(res.status, 200);
			const entry = readResponseStore();
			assert.strictEqual(entry.code, "abc123");
			assert.strictEqual(entry.state, state);
			await provider._stopCallbackServer();
		});

		test("rejects a redirect with a state mismatch", async () => {
			const provider = await createAuthProvider({ flow: "browser", callbackPort: 0 });
			await provider._startCallbackServer();
			const port = provider._callbackServer.address().port;
			const res = await fetch(`http://localhost:${port}/callback?code=abc123&state=wrong`);
			assert.strictEqual(res.status, 400);
			const entry = readResponseStore();
			assert.strictEqual(entry.error, "state_mismatch");
			await provider._stopCallbackServer();
		});

		test("rejects a redirect with a missing code", async () => {
			const provider = await createAuthProvider({ flow: "browser", callbackPort: 0 });
			await provider._startCallbackServer();
			const port = provider._callbackServer.address().port;
			const state = provider.state();
			const res = await fetch(`http://localhost:${port}/callback?state=${state}`);
			assert.strictEqual(res.status, 400);
			const entry = readResponseStore();
			assert.strictEqual(entry.error, "missing_code");
			await provider._stopCallbackServer();
		});

		test("clears the response store entry when stopped", async () => {
			const provider = await createAuthProvider({ flow: "browser", callbackPort: 0 });
			await provider._startCallbackServer();
			const port = provider._callbackServer.address().port;
			const state = provider.state();
			await fetch(`http://localhost:${port}/callback?code=abc123&state=${state}`);
			await provider._stopCallbackServer();
			assert.strictEqual(readResponseStore(), undefined);
		});
	});

	describe("prepareTokenRequest", () => {
		test("returns authorization_code params for the browser flow", async () => {
			const provider = await createAuthProvider({ flow: "browser", callbackPort: 4567 });
			provider.saveCodeVerifier("verifier");
			await provider._startCallbackServer();
			const port = provider._callbackServer.address().port;
			await fetch(`http://localhost:${port}/callback?code=code123&state=${provider.state()}`);
			const params = provider.prepareTokenRequest("app:mcp");
			assert.strictEqual(params.get("grant_type"), "authorization_code");
			assert.strictEqual(params.get("code"), "code123");
			assert.strictEqual(params.get("code_verifier"), "verifier");
			assert.strictEqual(params.get("redirect_uri"), "http://localhost:4567/callback");
			assert.strictEqual(params.get("scope"), "app:mcp");
			await provider._stopCallbackServer();
		});

		test("returns undefined for the non-interactive flow", async () => {
			const provider = await createAuthProvider({});
			assert.strictEqual(provider.prepareTokenRequest("app:mcp"), undefined);
		});

		test("omits code_verifier when PKCE is not in use", async () => {
			const provider = await createAuthProvider({ flow: "browser", callbackPort: 4567 });
			await provider._startCallbackServer();
			const port = provider._callbackServer.address().port;
			await fetch(`http://localhost:${port}/callback?code=code123&state=${provider.state()}`);
			const params = provider.prepareTokenRequest("app:mcp");
			assert.strictEqual(params.get("code_verifier"), null);
			await provider._stopCallbackServer();
		});
	});

	describe("callback server lifecycle", () => {
		test("stops the server and clears the store after the flow completes", async () => {
			const provider = await createAuthProvider({ flow: "browser", callbackPort: 0 });
			await provider._startCallbackServer();
			const port = provider._callbackServer.address().port;
			const state = provider.state();
			await fetch(`http://localhost:${port}/callback?code=abc123&state=${state}`);
			await provider._stopCallbackServer();
			assert.strictEqual(provider._callbackServer, undefined);
			assert.strictEqual(readResponseStore(), undefined);
		});

		test("enforces the callback timeout and stops the server", async () => {
			const provider = await createAuthProvider({ flow: "browser", callbackPort: 0 });
			provider._callbackTimeout = 50;
			await provider._startCallbackServer();
			await new Promise((resolve) => setTimeout(resolve, 120));
			assert.strictEqual(provider._callbackServer, undefined);
			assert.strictEqual(readResponseStore(), undefined);
		});

		test("does not resume a new flow with a stale entry from a prior flow", async () => {
			const provider = await createAuthProvider({ flow: "browser", callbackPort: 0 });
			await provider._startCallbackServer();
			const port = provider._callbackServer.address().port;
			const state = provider.state();
			await fetch(`http://localhost:${port}/callback?code=stale&state=${state}`);
			await provider._stopCallbackServer();
			// Start a new flow; the stale entry must not be returned.
			await provider._startCallbackServer();
			assert.strictEqual(readResponseStore(), undefined);
			await provider._stopCallbackServer();
		});

		test("binds to 0.0.0.0 by default and exposes a localhost redirect URL", async () => {
			const provider = await createAuthProvider({ flow: "browser", callbackPort: 0 });
			await provider._startCallbackServer();
			const address = provider._callbackServer.address();
			assert.strictEqual(address.address, "0.0.0.0");
			assert.strictEqual(provider.redirectUrl, `http://localhost:${address.port}/callback`);
			await provider._stopCallbackServer();
		});

		test("separates the bind IP from the redirect host", async () => {
			const provider = await createAuthProvider({
				flow: "browser",
				callbackPort: 0,
				callbackIp: "127.0.0.1",
				callbackHost: "app.example.com",
			});
			await provider._startCallbackServer();
			const address = provider._callbackServer.address();
			assert.strictEqual(address.address, "127.0.0.1");
			assert.strictEqual(provider.redirectUrl, `http://app.example.com:${address.port}/callback`);
			await provider._stopCallbackServer();
		});

		test("clears per-flow state when the server stops", async () => {
			const provider = await createAuthProvider({ flow: "browser", callbackPort: 0 });
			provider.saveCodeVerifier("verifier");
			await provider.redirectToAuthorization(new URL("https://app.base44.com/authorize"));
			const previousState = provider.state();
			assert.strictEqual(provider.isAuthorizationPending(), true);
			assert.strictEqual(provider.codeVerifier(), "verifier");
			await provider._stopCallbackServer();
			assert.strictEqual(provider.isAuthorizationPending(), false);
			assert.strictEqual(provider.codeVerifier(), "");
			assert.notStrictEqual(provider.state(), previousState);
			assert.strictEqual(provider.authorizationUrl(), undefined);
		});
	});
});
