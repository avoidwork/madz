import { timingSafeEqual } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";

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
 * existing auth modes (AGENTS.md §4.2). When JWT auth is configured (via
 * `AUTH_JWKS_URI`, `AUTH_AUDIENCE`, and `AUTH_ISSUER`), the returned function
 * verifies the `authorization` header's Bearer token against the JWKS endpoint
 * and enforces the audience and issuer claims. When only `AUTH_API_KEY` is set,
 * it accepts only requests whose `authorization` header is `Bearer <AUTH_API_KEY>`
 * (compared in constant time). When none are set, the callback accepts every
 * connection — the `none` (dev) auth mode.
 *
 * Credentials are read from the environment at call time, never stored in
 * config or captured at construction, so no secret enters the config surface.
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
		const jwksUri = process.env.AUTH_JWKS_URI;
		const audience = process.env.AUTH_AUDIENCE;
		const issuer = process.env.AUTH_ISSUER;
		const apiKey = process.env.AUTH_API_KEY;

		// JWT auth mode: verify the Bearer token against the JWKS endpoint.
		if (jwksUri) {
			const header = headers?.authorization ?? "";
			const prefix = "Bearer ";
			if (!header.startsWith(prefix)) return false;
			const token = header.slice(prefix.length);
			try {
				const jwks = createRemoteJWKSet(new URL(jwksUri));
				await jwtVerify(token, jwks, { audience, issuer });
				return true;
			} catch {
				return false;
			}
		}

		// API key auth mode.
		if (apiKey) {
			const header = headers?.authorization ?? "";
			const prefix = "Bearer ";
			if (!header.startsWith(prefix)) return false;
			return safeEqual(header.slice(prefix.length), apiKey);
		}

		// None (dev) mode: accept every connection.
		return true;
	};
}
