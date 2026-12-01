import { test, describe } from "node:test";
import assert from "node:assert";
import { setTimeout as sleep } from "node:timers/promises";
import { createAuthProvider } from "../../../src/mcp/authProvider.js";
import { getPollInFlight, pollForAuthorization } from "../../../src/mcp/authPoll.js";

// A zero interval and safety margin keep the loop fast; the tests care about
// ordering (code arrives after the poll starts), not wall-clock timing.
const FAST = { pollIntervalMs: 0, pollSafetyMs: 0 };

/**
 * Create a browser-flow provider with a running callback server.
 * @returns {Promise<{provider: object, port: number}>} The provider and its bound port.
 */
async function startedProvider() {
	const provider = await createAuthProvider({ flow: "browser", callbackPort: 0 });
	await provider._startCallbackServer();
	return { provider, port: provider._callbackServer.address().port };
}

describe("pollForAuthorization", () => {
	test("exchanges the code the callback stores, with no second call, and stops the server", async () => {
		const { provider, port } = await startedProvider();
		let captured;
		const authFn = async (prov, opts) => {
			captured = { prov, opts };
			return "AUTHORIZED";
		};
		provider.options.serverUrl = "https://example.com/mcp";

		// The poll starts BEFORE the callback arrives.
		const poll = pollForAuthorization(provider, { authFn, ...FAST });
		await sleep(0);
		await fetch(`http://localhost:${port}/callback?code=polled-code&state=${provider.state()}`);

		const result = await poll;
		assert.deepStrictEqual(result, { ok: true });
		assert.strictEqual(captured.prov, provider);
		assert.strictEqual(captured.opts.authorizationCode, "polled-code");
		assert.strictEqual(captured.opts.serverUrl, "https://example.com/mcp");
		assert.strictEqual(provider._callbackServer, undefined);
	});

	test("shares one loop per provider (single-flight) and clears it when done", async () => {
		const { provider, port } = await startedProvider();
		let calls = 0;
		const authFn = async () => {
			calls += 1;
			return "AUTHORIZED";
		};
		const first = pollForAuthorization(provider, { authFn, ...FAST });
		const second = pollForAuthorization(provider, { authFn, ...FAST });
		assert.strictEqual(first, second);
		assert.strictEqual(getPollInFlight(provider), first);

		await fetch(`http://localhost:${port}/callback?code=c&state=${provider.state()}`);
		await first;
		assert.strictEqual(calls, 1);
		assert.strictEqual(getPollInFlight(provider), undefined);
	});

	test("keeps waiting after a rejected redirect and succeeds on a valid one", async () => {
		const { provider, port } = await startedProvider();
		let captured;
		const authFn = async (_prov, opts) => {
			captured = opts;
			return "AUTHORIZED";
		};
		const poll = pollForAuthorization(provider, { authFn, ...FAST });
		await sleep(0);

		const bad = await fetch(`http://localhost:${port}/callback?code=bad&state=wrong`);
		assert.strictEqual(bad.status, 400);
		await sleep(0);
		assert.strictEqual(captured, undefined);

		await fetch(`http://localhost:${port}/callback?code=good&state=${provider.state()}`);
		assert.deepStrictEqual(await poll, { ok: true });
		assert.strictEqual(captured.authorizationCode, "good");
	});

	test("ends with an error when the callback server is not running", async () => {
		const provider = await createAuthProvider({ flow: "browser", callbackPort: 0 });
		const result = await pollForAuthorization(provider, {
			authFn: async () => "AUTHORIZED",
			...FAST,
		});
		assert.strictEqual(result.ok, false);
		assert.match(result.error, /timed out or was cancelled/);
	});

	test("ends with an error when the callback server stops while waiting", async () => {
		const { provider } = await startedProvider();
		const poll = pollForAuthorization(provider, { authFn: async () => "AUTHORIZED", ...FAST });
		await sleep(0);
		await provider._stopCallbackServer();
		const result = await poll;
		assert.strictEqual(result.ok, false);
		assert.match(result.error, /timed out or was cancelled/);
	});

	test("reports a failure when the exchange does not authorize", async () => {
		const { provider, port } = await startedProvider();
		const poll = pollForAuthorization(provider, { authFn: async () => "REDIRECT", ...FAST });
		await fetch(`http://localhost:${port}/callback?code=c&state=${provider.state()}`);
		const result = await poll;
		assert.strictEqual(result.ok, false);
		assert.match(result.error, /could not be exchanged/);
		await provider._stopCallbackServer();
	});

	test("reports the error message when the exchange throws", async () => {
		const { provider, port } = await startedProvider();
		const authFn = async () => {
			throw new Error("token endpoint exploded");
		};
		const poll = pollForAuthorization(provider, { authFn, ...FAST });
		await fetch(`http://localhost:${port}/callback?code=c&state=${provider.state()}`);
		const result = await poll;
		assert.deepStrictEqual(result, { ok: false, error: "token endpoint exploded" });
		await provider._stopCallbackServer();
	});
});
