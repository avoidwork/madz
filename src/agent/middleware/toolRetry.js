import { createMiddleware } from "langchain";
import { isTransientError } from "./errorClassifier.js";
import { logger } from "../../shared/logger.js";

/**
 * Create the tool retry middleware.
 *
 * Retries tool calls on transient errors (429, 5xx, ECONNRESET, ETIMEDOUT,
 * ENOTFOUND, socket errors) only for tools explicitly listed in the config.
 * Never retries non-transient errors or tools not in the list.
 *
 * @param {Object} options - Middleware options
 * @param {number} options.maxRetries - Maximum number of retries (0 disables)
 * @param {string[]} options.tools - Array of tool names to retry
 * @param {Function} [options.sleep] - Sleep function (injectable for tests)
 * @returns {Object} The middleware
 */
export function createToolRetryMiddleware(options = {}) {
	const { maxRetries = 0, tools = [], sleep = abortableSleep } = options;

	const toolSet = new Set(tools);

	return createMiddleware({
		name: "ToolRetry",
		async wrapToolCall(request, handler) {
			const toolName = request?.tool?.name ?? request?.name;

			// Only retry tools in the configured list
			if (!toolSet.has(toolName)) {
				return handler(request);
			}

			for (let attempt = 0; attempt <= maxRetries; attempt++) {
				try {
					return await handler(request);
				} catch (err) {
					if (!isTransientError(err)) throw err;
					if (attempt === maxRetries) throw err;
					if (request?.signal?.aborted) throw err;

					// Fixed delay for tool retries (no exponential backoff config
					// specified for tools in the issue — use 1s base)
					const delay = 1000 * (attempt + 1);
					logger.warn(
						{ tool: toolName, attempt: attempt + 1, maxRetries, delayMs: delay },
						"[resilience] Tool call transient error; retrying",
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
