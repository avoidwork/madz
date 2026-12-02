import { describe, it } from "node:test";
import assert from "node:assert";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { mcpAuthImpl, mcpStatusImpl, mcpTokensImpl } from "../../../src/tools/mcp/index.js";
import { createAuthProvider } from "../../../src/mcp/authProvider.js";
import { getPollInFlight } from "../../../src/mcp/authPoll.js";

/**
 * Audit tests for the MCP browser-OAuth "completed state" bug.
 *
 * Tests that characterize CURRENT (correct) behavior are plain `it`. Tests that
 * assert the EXPECTED behavior the bug breaks are marked `todo` so they are
 * reported as failing-by-design without failing the suite; remove `todo` when
 * the fix lands.
 */

const FAST = { pollIntervalMs: 0, pollSafetyMs: 0 };
const SERVER = "base44";

/**
 * Build a browser-flow provider backed by a temp token store, plus a fake SDK
 * `auth` that mimics the real two-leg behavior: leg 1 stores a verifier and
 * redirects; leg 2 (with `authorizationCode`) saves tokens in the shape the
 * real SDK produces (no `issued_at`).
 * @returns {Promise<object>} Fixture.
 */
async function fixture() {
	const dir = mkdtempSync(join(tmpdir(), "mcp-auth-"));
	const tokenStorePath = join(dir, "mcp_auth.json");
	const provider = await createAuthProvider(
		{ flow: "browser", callbackPort: 0, tokenStorePath },
		{ serverUrl: "https://app.base44.com/mcp", serverName: SERVER },
	);
	const exchanges = [];
	const authFn = async (prov, opts) => {
		if (opts.authorizationCode === undefined) {
			await prov.saveCodeVerifier("verifier");
			await prov.redirectToAuthorization(new URL("https://app.base44.com/oauth/authorize?x=1"));
			return "REDIRECT";
		}
		exchanges.push(opts.authorizationCode);
		await prov.saveTokens({ access_token: "at", refresh_token: "rt", expires_in: 3600 });
		return "AUTHORIZED";
	};
	return { dir, tokenStorePath, provider, authFn, exchanges };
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

describe("mcp auth completion (audit)", () => {
	it("CHARACTERIZATION: the exchange leg works — callback code is exchanged and tokens persisted", async () => {
		const { dir, tokenStorePath, provider, authFn, exchanges } = await fixture();
		const first = await mcpAuthImpl(
			{ action: "auth", server: SERVER },
			{ mcpProviders: { [SERVER]: provider }, authFn, pollOptions: FAST },
		);
		assert.strictEqual(first.status, "authorization-required");

		const res = await visitCallback(provider);
		assert.strictEqual(res.status, 200);
		assert.match(await res.text(), /Authorization complete/);

		await getPollInFlight(provider);
		assert.deepStrictEqual(exchanges, ["the-code"]);
		assert.strictEqual(provider.tokens().access_token, "at");
		assert.ok(JSON.parse(readFileSync(tokenStorePath, "utf-8"))[SERVER].tokens.access_token);
		rmSync(dir, { recursive: true, force: true });
	});

	it("CHARACTERIZATION: the TUI never consumes the MCP poll (Copilot's poll is awaited in app.js)", async () => {
		const app = await readFile(new URL("../../../src/tui/app.js", import.meta.url), "utf-8");
		assert.ok(app.includes("pollForToken"), "app.js awaits Copilot's pollForToken");
		assert.ok(
			!/mcp\/authPoll|getPollInFlight|pollForAuthorization/.test(app),
			"app.js has no MCP hook",
		);
	});

	it("EXPECTED: mcpAuthImpl reports completion to a caller-supplied hook", async () => {
		const { dir, provider, authFn } = await fixture();
		const events = [];
		await mcpAuthImpl(
			{ action: "auth", server: SERVER },
			{
				mcpProviders: { [SERVER]: provider },
				authFn,
				pollOptions: FAST,
				onAuthComplete: (e) => events.push(e),
			},
		);
		await visitCallback(provider);
		await getPollInFlight(provider);
		await sleep(10);
		rmSync(dir, { recursive: true, force: true });
		assert.strictEqual(events.length, 1);
		assert.strictEqual(events[0].server, SERVER);
		assert.strictEqual(events[0].ok, true);
	});

	it("EXPECTED: `status` reports authenticated right after the exchange", async () => {
		const { dir, tokenStorePath, provider, authFn } = await fixture();
		await mcpAuthImpl(
			{ action: "auth", server: SERVER },
			{ mcpProviders: { [SERVER]: provider }, authFn, pollOptions: FAST },
		);
		await visitCallback(provider);
		await getPollInFlight(provider);
		const status = await mcpStatusImpl({ action: "status", server: SERVER }, { tokenStorePath });
		rmSync(dir, { recursive: true, force: true });
		assert.strictEqual(status.flowState, "authenticated");
	});

	it("CHARACTERIZATION: `status`/`tokens` read the store the provider writes (nested { tokens })", async () => {
		const { dir, tokenStorePath, provider, authFn } = await fixture();
		await mcpAuthImpl(
			{ action: "auth", server: SERVER },
			{ mcpProviders: { [SERVER]: provider }, authFn, pollOptions: FAST },
		);
		await visitCallback(provider);
		await getPollInFlight(provider);

		const tokens = await mcpTokensImpl({ action: "tokens", server: SERVER }, { tokenStorePath });
		const status = await mcpStatusImpl({ action: "status", server: SERVER }, { tokenStorePath });
		rmSync(dir, { recursive: true, force: true });

		assert.strictEqual(tokens.present, true);
		assert.strictEqual(tokens.accessToken, "at", "token is read from entry.tokens");
		assert.strictEqual(tokens.valid, true);
		assert.strictEqual(
			status.flowState,
			"authenticated",
			"a freshly authorized server reads as authenticated",
		);
	});

	it("CHARACTERIZATION: with default timing the first pickup waits interval + safety = 10s", async () => {
		const poll = await readFile(new URL("../../../src/mcp/authPoll.js", import.meta.url), "utf-8");
		assert.match(poll, /POLL_INTERVAL_MS = 5_000/);
		assert.match(poll, /POLL_SAFETY_MS = 5_000/);
		assert.match(poll, /sleep\(interval \+ safety/);
	});

	it("reports a failed exchange to the completion hook with the error", async () => {
		const { dir, provider } = await fixture();
		const events = [];
		const failingAuthFn = async (prov, opts) => {
			if (opts.authorizationCode === undefined) {
				await prov.saveCodeVerifier("verifier");
				await prov.redirectToAuthorization(new URL("https://app.base44.com/oauth/authorize?x=1"));
				return "REDIRECT";
			}
			return "REDIRECT";
		};
		await mcpAuthImpl(
			{ action: "auth", server: SERVER },
			{
				mcpProviders: { [SERVER]: provider },
				authFn: failingAuthFn,
				pollOptions: FAST,
				onAuthComplete: (e) => events.push(e),
			},
		);
		await visitCallback(provider);
		await getPollInFlight(provider);
		await sleep(10);
		rmSync(dir, { recursive: true, force: true });
		assert.strictEqual(events.length, 1);
		assert.strictEqual(events[0].server, SERVER);
		assert.strictEqual(events[0].ok, false);
		assert.ok(events[0].error);
	});
});
