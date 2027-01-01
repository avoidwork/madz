import { createMiddleware } from "langchain";
import { isTransientError } from "./errorClassifier.js";
import { logger } from "../../shared/logger.js";

/**
 * Create the model retry middleware.
 *
 * Retries model calls on transient errors (429, 5xx, ECONNRESET, ETIMEDOUT,
 * ENOTFOUND, socket errors) with exponential backoff. Never retries non-transient
 * errors (4xx except 429, validation, auth failures).
 *
 * @param {Object} options - Middleware options
 * @param {number} options.maxRetries - Maximum number of retries (0 disables)
 * @param {number} options.backoffFactor - Exponential backoff multiplier (>=1)
 * @param {number} options.initialDelayMs - Initial delay in milliseconds
 * @param {Function} [options.sleep] - Sleep function (injectable for tests)
 * @returns {Object} The middleware
 */
export function createModelRetryMiddleware(options = {}) {
	const {
		maxRetries = 0,
		backoffFactor = 2,
		initialDelayMs = 1000,
		sleep = abortableSleep,
	} = options;

	return createMiddleware({
		name: "ModelRetry",
		async wrapModelCall(request, handler) {
			for (let attempt = 0; attempt <= maxRetries; attempt++) {
				try {
					return await handler(request);
				} catch (err) {
					if (!isTransientError(err)) throw err;
					if (attempt === maxRetries) throw err;
					if (request?.signal?.aborted) throw err;

					const delay = initialDelayMs * Math.pow(backoffFactor, attempt);
					logger.warn(
						{ attempt: attempt + 1, maxRetries, delayMs: delay },
						"[resilience] Model call transient error; retrying",
					);
					await sleep(delay, request?.signal);
				}
			}
		},
	});
}

/**
 * Sleep that rejects early when the signal aborts.
 * @param {number} ms - Delay in milliseconds
 * @param {AbortSignal} [signal] - Optional abort signal
 * @returns {Promise<void>} Resolves after the delay
 */
function abortableSleep(ms, signal) {
	return new Promise((resolve, reject) => {
		if (signal?.aborted) return reject(signal.reason ?? new Error("Aborted"));
		const onAbort = () => {
			clearTimeout(timer);
			reject(signal.reason ?? new Error("Aborted"));
		};
		const timer = setTimeout(() => {
			signal?.removeEventListener("abort", onAbort);
			resolve();
		}, ms);
		signal?.addEventListener("abort", onAbort, { once: true });
	});
}
