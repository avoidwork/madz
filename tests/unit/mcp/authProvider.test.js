import { test, describe } from "node:test";
import assert from "node:assert";
import {
	LangChainOAuthClientProvider,
	createAuthProvider,
	readResponseStore,
} from "../../../src/tools/mcp/authProvider.js";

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
			const provider = await createAuthProvider({
				provider: "mcp",
				scopes: ["app:mcp"],
				userId: "user-1",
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
		});

		test("polls for a token when authenticate returns a pending authId", async () => {
			const provider = await createAuthProvider({
				provider: "mcp",
				scopes: ["app:mcp"],
				userId: "user-1",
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

		test("transmits the captured code in the token request body", async () => {
			const provider = await createAuthProvider({ flow: "browser", callbackPort: 4567 });
			await provider._startCallbackServer();
			const port = provider._callbackServer.address().port;
			await fetch(`http://localhost:${port}/callback?code=captured-code&state=${provider.state()}`);
			const params = provider.prepareTokenRequest("app:mcp");
			assert.strictEqual(params.get("code"), "captured-code");
			await provider._stopCallbackServer();
		});

		test("returns undefined when no code is available so the SDK falls back to the passed authorizationCode", async () => {
			const provider = await createAuthProvider({ flow: "browser", callbackPort: 4567 });
			await provider._startCallbackServer();
			// No redirect captured, so no code is available on the instance or
			// in the response store. `prepareTokenRequest` must return
			// `undefined` so the SDK falls back to the passed `authorizationCode`.
			assert.strictEqual(provider.prepareTokenRequest("app:mcp"), undefined);
			await provider._stopCallbackServer();
		});

		test("falls back to the response store entry when the instance code is unset", async () => {
			const provider = await createAuthProvider({ flow: "browser", callbackPort: 4567 });
			await provider._startCallbackServer();
			const port = provider._callbackServer.address().port;
			await fetch(`http://localhost:${port}/callback?code=store-code&state=${provider.state()}`);
			// Clear the instance code to simulate the store-only path.
			provider._authorizationCode = undefined;
			const params = provider.prepareTokenRequest("app:mcp");
			assert.strictEqual(params.get("code"), "store-code");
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
