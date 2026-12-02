import { test, describe, afterEach } from "node:test";
import assert from "node:assert";
import { setTimeout as sleep } from "node:timers/promises";
import { createAuthProvider } from "../../../src/tools/mcp/authProvider.js";
import {
	getPollInFlight,
	pollForAuthorization,
	setAuthCompleteHandler,
} from "../../../src/tools/mcp/authPoll.js";

// A zero interval and safety margin keep the loop fast; the tests care about
// ordering (code arrives after the poll starts), not wall-clock timing.
const FAST = { pollIntervalMs: 0, pollSafetyMs: 0 };

afterEach(() => setAuthCompleteHandler(null));

/**
 * Build a browser-flow provider backed by a temp token store, plus a fake SDK
 * `auth` that mimics the real two-leg behavior: leg 1 stores a verifier and
 * redirects; leg 2 (with `authorizationCode`) saves tokens and returns
 * `AUTHORIZED`.
 * @returns {Promise<object>} Fixture.
 */
async function fixture() {
	const provider = await createAuthProvider(
		{ flow: "browser", callbackPort: 0 },
		{ serverUrl: "https://app.base44.com/mcp", serverName: "base44" },
	);
	const authFn = async (prov, opts) => {
		if (opts.authorizationCode === undefined) {
			await prov.saveCodeVerifier("verifier");
			await prov.redirectToAuthorization(new URL("https://app.base44.com/oauth/authorize?x=1"));
			return "REDIRECT";
		}
		await prov.saveTokens({ access_token: "at", refresh_token: "rt", expires_in: 3600 });
		return "AUTHORIZED";
	};
	return { provider, authFn };
}

/**
 * Hit the provider's callback exactly as the browser redirect would.
 * @param {object} provider - Provider with a running callback server.
 * @returns {Promise<Response>} The callback response.
 */
function visitCallback(provider) {
	const port = provider._callbackServer.address().port;
	return fetch(`http://localhost:${port}/callback?code=the-code&state=${provider.state()}`);
}

describe("pollForAuthorization", () => {
	test("exchanges the captured callback code and returns ok", async () => {
		const { provider, authFn } = await fixture();
		await provider._startCallbackServer();
		const poll = pollForAuthorization(provider, { authFn, ...FAST });
		await visitCallback(provider);
		const result = await poll;
		assert.strictEqual(result.ok, true);
		assert.strictEqual(provider._callbackServer, undefined);
		assert.strictEqual(provider.tokens().access_token, "at");
	});

	test("returns ok:false when the code cannot be exchanged", async () => {
		const { provider } = await fixture();
		await provider._startCallbackServer();
		const failingAuthFn = async (prov, opts) => {
			if (opts.authorizationCode === undefined) {
				await prov.saveCodeVerifier("verifier");
				await prov.redirectToAuthorization(new URL("https://app.base44.com/oauth/authorize?x=1"));
				return "REDIRECT";
			}
			return "REDIRECT";
		};
		const poll = pollForAuthorization(provider, { authFn: failingAuthFn, ...FAST });
		await visitCallback(provider);
		const result = await poll;
		assert.strictEqual(result.ok, false);
		assert.match(result.error, /could not be exchanged/i);
	});

	test("returns ok:false when the callback server is gone (timeout)", async () => {
		const { provider, authFn } = await fixture();
		await provider._startCallbackServer();
		const poll = pollForAuthorization(provider, { authFn, ...FAST });
		await provider._stopCallbackServer();
		const result = await poll;
		assert.strictEqual(result.ok, false);
		assert.match(result.error, /timed out|was cancelled/i);
	});

	test("is single-flight per provider", async () => {
		const { provider, authFn } = await fixture();
		await provider._startCallbackServer();
		const first = pollForAuthorization(provider, { authFn, ...FAST });
		const second = pollForAuthorization(provider, { authFn, ...FAST });
		assert.strictEqual(first, second);
		await visitCallback(provider);
		await first;
		assert.strictEqual(getPollInFlight(provider), undefined);
	});

	test("reports the outcome to the registered completion handler", async () => {
		const { provider, authFn } = await fixture();
		const events = [];
		setAuthCompleteHandler((r) => events.push(r));
		await provider._startCallbackServer();
		const poll = pollForAuthorization(provider, { authFn, ...FAST });
		await visitCallback(provider);
		await poll;
		await sleep(10);
		assert.strictEqual(events.length, 1);
		assert.strictEqual(events[0].ok, true);
	});
});
