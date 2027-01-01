/**
 * Classify whether an error is transient (retryable) or not.
 *
 * Transient errors: HTTP 429, HTTP 5xx, ECONNRESET, ETIMEDOUT, ENOTFOUND,
 * and socket-level errors. All other errors are non-transient.
 *
 * @module src/agent/middleware/errorClassifier
 */

/** Network-level error codes that indicate transient failures. */
const TRANSIENT_CODES = new Set([
	"ECONNRESET",
	"ETIMEDOUT",
	"ENOTFOUND",
	"ECONNREFUSED",
	"EPIPE",
	"EAI_AGAIN",
]);

/**
 * Determine whether an error is transient and should be retried.
 *
 * Checks HTTP status codes (429, 5xx) and network error codes
 * (ECONNRESET, ETIMEDOUT, ENOTFOUND, socket errors).
 *
 * @param {Error} err - The caught error to classify
 * @returns {boolean} True if the error is transient (retryable)
 */
export function isTransientError(err) {
	if (!err) return false;

	// Check HTTP status code
	const status = err.status ?? err.response?.status ?? err.statusCode;
	if (status !== undefined && status !== null) {
		const code = Number(status);
		// 429 Too Many Requests
		if (code === 429) return true;
		// 5xx Server Errors
		if (code >= 500 && code <= 599) return true;
		// All other HTTP errors are non-transient
		return false;
	}

	// Check network error codes
	if (err.code && TRANSIENT_CODES.has(err.code)) return true;

	// Check for socket-level errors
	if (err.type === "system" && err.syscall) return true;

	// Check nested cause for network errors
	if (err.cause && err.cause.code && TRANSIENT_CODES.has(err.cause.code)) {
		return true;
	}

	return false;
}
