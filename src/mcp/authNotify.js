import { logger } from "../shared/logger.js";

/**
 * Handler invoked when an MCP OAuth authorization poll finishes. `null` when
 * no handler is registered (e.g. no TUI).
 * @type {Function|null}
 */
let authCompleteHandler = null;

/**
 * Register the handler invoked when an MCP authorization poll completes. Pass
 * `null` to clear. The handler surfaces the outcome to the user. Mirrors
 * `setAuthRequiredHandler` in `provider/copilotAuth.js`.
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
