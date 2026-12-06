import { createTokenBudget } from "./tokenBudget.js";

/** Default retry delay (ms) when a 429 carries no `retry-after` hint. */
export const DEFAULT_RETRY_AFTER_MS = 60_000;

// Module-level shared token budget. Every `createChatModel` call with
// `maxTokensMinute > 0` paces against this single instance so the orchestrator
// and all subagents share one rolling window (not an independent budget each).
// Lazily created; a changed `maxTokensMinute` updates the limit of the existing
// instance (via `setLimit`) so the rolling window of consumed tokens is kept.
// Enforcement happens in the `TokenBudget` middleware
// (`src/provider/tokenBudgetMiddleware.js`), which reads this same instance —
// NOT by patching the returned model's `invoke`/`stream`, which `bindTools()`
// would orphan.
let sharedTokenBudget = null;
let sharedTokenBudgetMax = 0;

/**
 * Get (or lazily create) the shared token budget for a given
 * `maxTokensMinute`. All model instances with the same value share one window.
 * @param {number} maxTokensMinute - Rolling tokens-per-minute budget
 * @returns {Object} The shared token budget instance
 */
export function getSharedTokenBudget(maxTokensMinute) {
	if (sharedTokenBudget === null) {
		sharedTokenBudget = createTokenBudget(maxTokensMinute);
		sharedTokenBudgetMax = maxTokensMinute;
	} else if (sharedTokenBudgetMax !== maxTokensMinute) {
		sharedTokenBudget.setLimit(maxTokensMinute);
		sharedTokenBudgetMax = maxTokensMinute;
	}
	return sharedTokenBudget;
}

/**
 * Reset the shared token budget. Exported for tests so a fresh budget is used
 * for subsequent model creation.
 */
export function resetTokenBudget() {
	sharedTokenBudget = null;
	sharedTokenBudgetMax = 0;
}

/**
 * Read a header from a `Headers` instance or a plain object (case-insensitive).
 * @param {Headers|Object|undefined} headers - The headers container
 * @param {string} name - Lower-case header name
 * @returns {string|number|undefined} The header value, if any
 */
function readHeader(headers, name) {
	if (!headers) return undefined;
	if (typeof headers.get === "function") return headers.get(name) ?? undefined;
	if (typeof headers === "object") {
		const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
		return key === undefined ? undefined : headers[key];
	}
	return undefined;
}

const MIN_RETRY_DELAY_MS = 1_000;
const MAX_RETRY_DELAY_MS = 120_000;

/**
 * Resolve the retry delay for a rate-limit error.
 * Prefers the `retry-after` header (seconds or HTTP-date) when present;
 * otherwise returns the supplied default.
 * @param {Error} err - The rate-limit error
 * @param {number} defaultMs - Fallback delay in milliseconds
 * @returns {number} Delay in milliseconds
 */
export function getRetryDelayMs(err, defaultMs) {
	const clamp = (ms) => Math.min(MAX_RETRY_DELAY_MS, Math.max(MIN_RETRY_DELAY_MS, ms));
	const header =
		readHeader(err?.headers, "retry-after") ?? readHeader(err?.response?.headers, "retry-after");
	if (header !== undefined && header !== null) {
		const raw = String(header).trim();
		if (raw !== "") {
			const seconds = Number(raw);
			if (Number.isFinite(seconds) && seconds >= 0) return clamp(seconds * 1000);
			const date = Date.parse(raw);
			if (!Number.isNaN(date)) {
				const delay = date - Date.now();
				if (delay > 0) return clamp(delay);
			}
		}
	}
	return clamp(defaultMs);
}
