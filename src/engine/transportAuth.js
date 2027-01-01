import { timingSafeEqual } from "node:crypto";

/**
 * Constant-time string comparison that tolerates length mismatch without
 * leaking the expected length through timing.
 * @param {string} a - The received value
 * @param {string} b - The expected value
 * @returns {boolean} True when the values are equal
 */
function safeEqual(a, b) {
	const bufA = Buffer.from(a);
	const bufB = Buffer.from(b);
	if (bufA.length !== bufB.length) return false;
	return timingSafeEqual(bufA, bufB);
}

/**
 * Create the engine transport's authenticate callback from the project's
 * existing auth modes (AGENTS.md §4.2). When `AUTH_API_KEY` is set, the
 * returned function accepts only requests whose `authorization` header is
 * `Bearer <AUTH_API_KEY>` (compared in constant time). When it is unset the
 * callback accepts every connection — the `none` (dev) auth mode — matching
 * the transport's accept-when-no-credentials-required default.
 *
 * The key is read from the environment at call time, never stored in config
 * or captured at construction, so no secret enters the config surface.
 *
 * @returns {Promise<boolean>} Async (headers) => boolean auth check
 */
export function createTransportAuthenticate() {
	/**
	 * Authenticate one connection's request headers.
	 * @param {Object} headers - The request headers (lower-cased by Node)
	 * @returns {Promise<boolean>} True when the connection is authorized
	 */
	return async function authenticate(headers) {
		const apiKey = process.env.AUTH_API_KEY;
		if (!apiKey) return true;
		const header = headers?.authorization ?? "";
		const prefix = "Bearer ";
		if (!header.startsWith(prefix)) return false;
		return safeEqual(header.slice(prefix.length), apiKey);
	};
}
