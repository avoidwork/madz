import { setTimeout as sleep } from "node:timers/promises";
import { auth as sdkAuth } from "@modelcontextprotocol/client";
import { readResponseStore } from "./authProvider.js";
import { logger } from "../../shared/logger.js";

/**
 * Polling interval (ms). The MCP browser flow polls the local callback
 * response store, so a short interval is safe and keeps the TUI responsive
 * after the user completes sign-in.
 * @type {number}
 */
const POLL_INTERVAL_MS = 1_000;

/**
 * Safety margin (ms) added to every sleep. The local callback store is polled,
 * so no additional margin is needed.
 * @type {number}
 */
const POLL_SAFETY_MS = 0;

/**
 * Maximum number of polling attempts before giving up. At a 1s interval this
 * covers the callback server's 300s timeout (`DEFAULT_CALLBACK_TIMEOUT` in
 * `authProvider.js`), so the poll never gives up before the callback server
 * stops itself.
 * @type {number}
 */
const MAX_POLL_ATTEMPTS = 300;

/**
 * Handler invoked when an MCP OAuth authorization poll finishes. `null` when
 * no handler is registered (e.g. no TUI). Mirrors `setAuthRequiredHandler` in
 * `copilotAuth.js`.
 * @type {Function|null}
 */
let authCompleteHandler = null;

/**
 * Register the handler invoked when an MCP authorization poll completes. Pass
 * `null` to clear. The handler surfaces the outcome to the user.
 * @param {Function|null} handler - The handler, or null to clear
 * @returns {void}
 */
export function setAuthCompleteHandler(handler) {
	authCompleteHandler = handler;
}

/**
 * Report an MCP authorization outcome to the registered handler. A failing
 * handler is logged and never propagates.
 * @param {{server: string, ok: boolean, error?: string}} result - The outcome
 * @returns {void}
 */
export function notifyAuthComplete(result) {
	if (!authCompleteHandler) return;
	try {
		authCompleteHandler(result);
	} catch (err) {
		logger.warn(`[mcp] OAuth completion handler failed: ${err?.message || err}`);
	}
}

/**
 * In-flight polls keyed by provider instance (single-flight), mirroring
 * `copilotAuth.js`'s `pollsInFlight`.
 * @type {WeakMap<object, Promise<{ok: boolean, error?: string}>>}
 */
const pollsInFlight = new WeakMap();

/**
 * The in-flight poll for a provider, if any.
 * @param {object} provider - The OAuth provider instance.
 * @returns {Promise<{ok: boolean, error?: string}>|undefined} The in-flight poll.
 */
export function getPollInFlight(provider) {
	return pollsInFlight.get(provider);
}

/**
 * Poll for the authorization code captured by the localhost callback server,
 * then exchange it for tokens via the SDK's `auth` and persist them. This is
 * the MCP equivalent of `copilotAuth.js`'s `pollForToken`: the callback
 * handler only stores the code in the response store, and this loop is what
 * picks it up and completes the flow.
 *
 * Single-flight per provider: concurrent calls share one loop. The loop ends
 * when tokens are persisted, the exchange fails, or the callback server is no
 * longer running (it stops itself after the provider's callback timeout). The
 * outcome is reported to the registered completion handler on both success and
 * failure.
 * @param {object} provider - The OAuth provider instance.
 * @param {object} [opts] - Options
 * @param {Function} [opts.authFn] - The SDK `auth` function (defaults to the SDK's `auth`).
 * @param {number} [opts.pollIntervalMs] - Polling interval (default 5000).
 * @param {number} [opts.pollSafetyMs] - Safety margin added to each sleep (default 5000).
 * @param {number} [opts.maxAttempts] - Maximum polling attempts (default 120).
 * @returns {Promise<{ok: boolean, error?: string}>} The result.
 */
export function pollForAuthorization(provider, opts = {}) {
	const existing = pollsInFlight.get(provider);
	if (existing) return existing;
	const promise = runPoll(provider, opts).finally(() => pollsInFlight.delete(provider));
	pollsInFlight.set(provider, promise);
	return promise;
}

/**
 * The polling loop behind `pollForAuthorization`.
 * @param {object} provider - The OAuth provider instance.
 * @param {object} opts - Options (see `pollForAuthorization`)
 * @returns {Promise<{ok: boolean, error?: string}>} The result.
 */
async function runPoll(provider, opts) {
	const authFn = opts.authFn || sdkAuth;
	const interval = opts.pollIntervalMs ?? POLL_INTERVAL_MS;
	const safety = opts.pollSafetyMs ?? POLL_SAFETY_MS;
	const maxAttempts = opts.maxAttempts ?? MAX_POLL_ATTEMPTS;
	let attempts = 0;

	while (attempts < maxAttempts) {
		// The callback server stops itself on timeout (or after a completed
		// exchange), which ends the flow.
		if (!provider._callbackServer) {
			return finish(provider, { ok: false, error: "Authorization timed out or was cancelled" });
		}

		const entry = readResponseStore();
		if (entry?.code) {
			try {
				const result = await authFn(provider, {
					serverUrl: provider.options?.serverUrl,
					authorizationCode: entry.code,
				});
				if (result === "AUTHORIZED") {
					await provider._stopCallbackServer?.();
					return finish(provider, { ok: true });
				}
				return finish(provider, {
					ok: false,
					error: "The authorization code could not be exchanged for tokens",
				});
			} catch (err) {
				return finish(provider, { ok: false, error: err?.message || String(err) });
			}
		}

		// A bad redirect (missing code / state mismatch) is recorded with an
		// `error`; keep waiting, since a valid redirect overwrites the entry.
		if (entry?.error) {
			logger.debug(`[mcp] OAuth callback rejected: ${entry.error}`);
		}
		attempts += 1;
		// unref'd so a pending poll never keeps the process alive.
		await sleep(interval + safety, undefined, { ref: false });
	}

	return finish(provider, { ok: false, error: "Polling timed out" });
}

/**
 * Report a poll outcome to the registered completion handler and return it.
 * @param {object} provider - The OAuth provider instance.
 * @param {{ok: boolean, error?: string}} result - The outcome.
 * @returns {{ok: boolean, error?: string}} The outcome.
 */
function finish(provider, result) {
	notifyAuthComplete({ server: provider._serverName, ...result });
	return result;
}
