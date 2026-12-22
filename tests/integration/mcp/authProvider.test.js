import { describe, it } from "node:test";
import assert from "node:assert";
import { createServer } from "node:http";
import {
	LangChainOAuthClientProvider,
	createAuthProvider,
	readResponseStore,
} from "../../../src/tools/mcp/authProvider.js";

/**
 * Integration tests for the browser-based OAuth2 flow with a container/host
 * bridge. These spin up a mock authorization server and a provider callback
 * server, then simulate the host browser redirect to the callback port.
 */

describe("MCP browser OAuth2 flow (integration)", () => {
	it("captures the authorization code via the callback server and exchanges it", async () => {
		// Mock authorization server that issues a code and redirects the browser
		// to the callback URI.
		const authServer = createServer((req, res) => {
			const url = new URL(req.url, "http://localhost");
			if (url.pathname === "/authorize") {
				const state = url.searchParams.get("state");
				const redirect = url.searchParams.get("redirect_uri");
				res.writeHead(302, { Location: `${redirect}?code=mock-code&state=${state}` });
				res.end();
				return;
			}
			res.writeHead(404);
			res.end();
		});
		await new Promise((resolve) => authServer.listen(0, "127.0.0.1", resolve));
		const authPort = authServer.address().port;

		// Use 127.0.0.1 rather than `localhost` for both the mock server and the
		// provider's redirect host: resolving the `localhost` hostname requires
		// DNS or an /etc/hosts entry. Environments without either (containers,
		// sandboxes) fail the lookup with EAI_AGAIN, which leaves the test's
		// await pending and hangs the suite instead of failing cleanly.
		const provider = await createAuthProvider({
			flow: "browser",
			callbackPort: 0,
			callbackHost: "127.0.0.1",
		});
		await provider._startCallbackServer();
		const callbackPort = provider._callbackServer.address().port;
		const state = provider.state();

		// Build the authorization URL and simulate the browser flow. Follow the
		// redirect so the callback server actually receives the code.
		const authUrl = new URL(`http://127.0.0.1:${authPort}/authorize`);
		authUrl.searchParams.set("state", state);
		authUrl.searchParams.set("redirect_uri", `http://127.0.0.1:${callbackPort}/callback`);
		const res = await fetch(authUrl.href);
		assert.strictEqual(res.status, 200);

		// The callback server should have captured the code.
		const entry = readResponseStore();
		assert.strictEqual(entry.code, "mock-code");
		assert.strictEqual(entry.state, state);

		// The provider can exchange the code for tokens.
		provider.saveCodeVerifier("verifier");
		const params = provider.prepareTokenRequest("app:mcp");
		assert.strictEqual(params.get("grant_type"), "authorization_code");
		assert.strictEqual(params.get("code"), "mock-code");
		assert.strictEqual(params.get("code_verifier"), "verifier");
		assert.strictEqual(params.get("redirect_uri"), `http://127.0.0.1:${callbackPort}/callback`);

		await provider._stopCallbackServer();
		await new Promise((resolve) => authServer.close(resolve));
	});

	it("rejects a state mismatch from the mock authorization server", async () => {
		const provider = await createAuthProvider({
			flow: "browser",
			callbackPort: 0,
			callbackHost: "127.0.0.1",
		});
		await provider._startCallbackServer();
		const callbackPort = provider._callbackServer.address().port;

		// Simulate a redirect with a wrong state.
		const res = await fetch(
			`http://127.0.0.1:${callbackPort}/callback?code=mock-code&state=wrong-state`,
		);
		assert.strictEqual(res.status, 400);
		const entry = readResponseStore();
		assert.strictEqual(entry.error, "state_mismatch");

		await provider._stopCallbackServer();
	});

	it("prints the authorization URL directly and does not pause the graph", async () => {
		const provider = await createAuthProvider({ flow: "browser", callbackPort: 0 });
		// `redirectToAuthorization` must start the callback server and return
		// without pausing the agent graph via the clarify/interrupt bridge.
		await provider.redirectToAuthorization(new URL("https://app.base44.com/authorize"));
		assert.ok(provider._callbackServer, "callback server is started to capture the code");
		// The flow returns immediately (no graph pause); the callback server is
		// still running so the code can be captured for the token exchange.
		await provider._stopCallbackServer();
	});

	it("exposes a callback redirect URL and client metadata for the browser flow", async () => {
		const provider = await createAuthProvider({
			flow: "browser",
			callbackPort: 4567,
			clientId: "my-client",
		});
		assert.strictEqual(provider.redirectUrl, "http://localhost:4567/callback");
		assert.deepStrictEqual(provider.clientMetadata, {
			redirect_uris: ["http://localhost:4567/callback"],
			client_name: "my-client",
		});
		assert.ok(provider instanceof LangChainOAuthClientProvider);
	});
});

describe("MCP device OAuth2 flow (integration)", () => {
	it("completes the device flow against a mock authorization server advertising a device endpoint", async () => {
		// Mock authorization server that advertises a device authorization
		// endpoint and a token endpoint, and issues a device code.
		const authServer = createServer((req, res) => {
			const url = new URL(req.url, "http://localhost");
			if (url.pathname === "/.well-known/oauth-authorization-server") {
				res.writeHead(200, { "Content-Type": "application/json" });
				res.end(
					JSON.stringify({
						issuer: `http://127.0.0.1:${authServer.address().port}`,
						authorization_endpoint: `http://127.0.0.1:${authServer.address().port}/authorize`,
						token_endpoint: `http://127.0.0.1:${authServer.address().port}/token`,
						device_authorization_endpoint: `http://127.0.0.1:${authServer.address().port}/device`,
					}),
				);
				return;
			}
			if (url.pathname === "/.well-known/oauth-protected-resource") {
				res.writeHead(404);
				res.end();
				return;
			}
			if (url.pathname === "/device") {
				res.writeHead(200, { "Content-Type": "application/json" });
				res.end(
					JSON.stringify({
						device_code: "device-code-int",
						user_code: "ABCD-EFGH",
						verification_uri: `http://127.0.0.1:${authServer.address().port}/device`,
						expires_in: 600,
						interval: 1,
					}),
				);
				return;
			}
			if (url.pathname === "/token") {
				res.writeHead(200, { "Content-Type": "application/json" });
				res.end(JSON.stringify({ access_token: "access-token", token_type: "Bearer" }));
				return;
			}
			res.writeHead(404);
			res.end();
		});
		await new Promise((resolve) => authServer.listen(0, "127.0.0.1", resolve));
		const serverUrl = `http://127.0.0.1:${authServer.address().port}`;

		const provider = await createAuthProvider(
			{ flow: "device", clientId: "my-client" },
			{ serverUrl },
		);
		let surfaced;
		provider.onDeviceCode((info) => {
			surfaced = info;
		});

		const params = await provider.prepareTokenRequest("app:mcp");
		assert.strictEqual(params.get("grant_type"), "urn:ietf:params:oauth:grant-type:device_code");
		assert.strictEqual(params.get("device_code"), "device-code-int");
		assert.strictEqual(surfaced.verificationUri, `${serverUrl}/device`);
		assert.strictEqual(surfaced.userCode, "ABCD-EFGH");

		await new Promise((resolve) => authServer.close(resolve));
	});
});
