import { auth as sdkAuth } from "@modelcontextprotocol/client";
import { logger } from "../../shared/logger.js";

/**
 * Handler invoked when an MCP OAuth authorization completes. `null` when no
 * handler is registered (e.g. no TUI). Mirrors `setAuthRequiredHandler` in
 * `copilotAuth.js`.
 * @type {Function|null}
 */
let authCompleteHandler = null;

/**
 * Register the handler invoked when an MCP authorization completes. Pass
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
 * In-flight exchanges keyed by provider instance (single-flight), mirroring
 * `copilotAuth.js`'s `pollsInFlight`.
 * @type {WeakMap<object, Promise<{ok: boolean, error?: string}>>}
 */
const exchangesInFlight = new WeakMap();

/**
 * The in-flight exchange for a provider, if any.
 * @param {object} provider - The OAuth provider instance.
 * @returns {Promise<{ok: boolean, error?: string}>|undefined} The in-flight exchange.
 */
export function getPollInFlight(provider) {
	return exchangesInFlight.get(provider);
}

/**
 * Wait for the authorization code captured by the localhost callback server,
 * then exchange it for tokens via the SDK's `auth` and persist them.
 *
 * The callback server resolves a promise on the provider when it captures a
 * valid code; this awaits that promise directly rather than polling the
 * response store. The exchange ends when tokens are persisted, the exchange
 * fails, or the callback server stops (which rejects the promise). The
 * outcome is reported to the registered completion handler on both success
 * and failure.
 *
 * Single-flight per provider: concurrent calls share one exchange.
 * @param {object} provider - The OAuth provider instance.
 * @param {object} [opts] - Options
 * @param {Function} [opts.authFn] - The SDK `auth` function (defaults to the SDK's `auth`).
 * @returns {Promise<{ok: boolean, error?: string}>} The result.
 */
export function pollForAuthorization(provider, opts = {}) {
	const existing = exchangesInFlight.get(provider);
	if (existing) return existing;
	const promise = runExchange(provider, opts).finally(() => exchangesInFlight.delete(provider));
	exchangesInFlight.set(provider, promise);
	return promise;
}

/**
 * The exchange behind `pollForAuthorization`.
 * @param {object} provider - The OAuth provider instance.
 * @param {object} opts - Options (see `pollForAuthorization`)
 * @returns {Promise<{ok: boolean, error?: string}>} The result.
 */
async function runExchange(provider, opts) {
	const authFn = opts.authFn || sdkAuth;

	let captured;
	try {
		captured = await provider.waitForAuthorizationCode?.();
	} catch (err) {
		return finish(provider, { ok: false, error: err?.message || String(err) });
	}

	if (!captured?.code) {
		return finish(provider, { ok: false, error: "Authorization timed out or was cancelled" });
	}

	logger.info(
		{ server: provider._serverName, hasCode: true },
		`[mcp] OAuth exchange found authorization code; exchanging for tokens`,
	);
	try {
		const result = await authFn(provider, {
			serverUrl: provider.options?.serverUrl,
			authorizationCode: captured.code,
		});
		logger.info({ server: provider._serverName, result }, `[mcp] OAuth exchange result: ${result}`);
		if (result === "AUTHORIZED") {
			await provider._stopCallbackServer?.();
			return finish(provider, { ok: true });
		}
		return finish(provider, {
			ok: false,
			error: "The authorization code could not be exchanged for tokens",
		});
	} catch (err) {
		logger.info(
			{ server: provider._serverName, error: err?.message || String(err) },
			`[mcp] OAuth exchange threw`,
		);
		return finish(provider, { ok: false, error: err?.message || String(err) });
	}
}

/**
 * Report an exchange outcome to the registered completion handler and return it.
 * @param {object} provider - The OAuth provider instance.
 * @param {{ok: boolean, error?: string}} result - The outcome.
 * @returns {{ok: boolean, error?: string}} The outcome.
 */
function finish(provider, result) {
	notifyAuthComplete({ server: provider._serverName, ...result });
	return result;
}
