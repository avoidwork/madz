import { setTimeout as sleep } from "node:timers/promises";
import { auth as sdkAuth } from "@modelcontextprotocol/client";
import { readResponseStore } from "./authProvider.js";
import { logger } from "../shared/logger.js";

/**
 * Polling interval (ms). Mirrors `copilotAuth.js`'s default device-flow
 * interval (`deviceCode.interval ?? 5` seconds).
 * @type {number}
 */
const POLL_INTERVAL_MS = 5_000;

/**
 * Safety margin (ms) added to every sleep. Mirrors `copilotAuth.js`'s
 * `POLL_SAFETY_MS`.
 * @type {number}
 */
const POLL_SAFETY_MS = 5_000;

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
 * longer running (it stops itself after the provider's callback timeout).
 * @param {object} provider - The OAuth provider instance.
 * @param {object} [opts] - Options
 * @param {Function} [opts.authFn] - The SDK `auth` function (defaults to the SDK's `auth`).
 * @param {number} [opts.pollIntervalMs] - Polling interval (default 5000).
 * @param {number} [opts.pollSafetyMs] - Safety margin added to each sleep (default 5000).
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

	while (true) {
		// The callback server stops itself on timeout (or after a completed
		// exchange), which ends the flow.
		if (!provider._callbackServer) {
			return { ok: false, error: "Authorization timed out or was cancelled" };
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
					logger.info(
						{ server: provider._serverName },
						"[mcp] Authorization code exchanged and tokens persisted.",
					);
					return { ok: true };
				}
				return { ok: false, error: "The authorization code could not be exchanged for tokens" };
			} catch (err) {
				return { ok: false, error: err?.message || String(err) };
			}
		}

		// A bad redirect (missing code / state mismatch) is recorded with an
		// `error`; keep waiting, since a valid redirect overwrites the entry.
		if (entry?.error) {
			logger.debug(`[mcp] OAuth callback rejected: ${entry.error}`);
		}
		// unref'd so a pending poll never keeps the process alive.
		await sleep(interval + safety, undefined, { ref: false });
	}
}
