import { timingSafeEqual } from "node:crypto";
import { jwtVerify } from "jose";

// ---------------------------------------------------------------------------
// Agent Protocol — Bearer token authentication
// ---------------------------------------------------------------------------
// Supports a static API key (MADZ_AGENT_PROTOCOL_API_KEY, timing-safe compare)
// or an HS256 JWT verified with MADZ_AGENT_PROTOCOL_JWT_SECRET. Credentials
// come only from environment variables so they never land in config.yaml.
// When neither is configured, requests pass through and the server logs a
// warning at startup (the default loopback bind limits exposure).

const JWT_ALG = "HS256";

/**
 * Constant-time string comparison that tolerates unequal lengths.
 * @param {string} a - First string.
 * @param {string} b - Second string.
 * @returns {boolean} True when the strings are equal.
 */
function safeEqual(a, b) {
	const bufA = Buffer.from(a);
	const bufB = Buffer.from(b);
	if (bufA.length !== bufB.length) return false;
	return timingSafeEqual(bufA, bufB);
}

/**
 * Create the authentication middleware for the Agent Protocol server.
 *
 * The middleware extracts the bearer token from the `Authorization` header and
 * validates it against the configured API key and/or JWT secret. It never
 * echoes the token or any credential material in its result.
 *
 * @param {Object} [options]
 * @param {string} [options.apiKey] - Static API key (defaults to env MADZ_AGENT_PROTOCOL_API_KEY).
 * @param {string} [options.jwtSecret] - HS256 signing secret (defaults to env MADZ_AGENT_PROTOCOL_JWT_SECRET).
 * @returns {{ configured: boolean, authenticate: (headerValue: string|undefined) => Promise<{ok: boolean}> }}
 */
export function createAuthMiddleware(options = {}) {
	const apiKey = options.apiKey ?? process.env.MADZ_AGENT_PROTOCOL_API_KEY ?? "";
	const jwtSecret = options.jwtSecret ?? process.env.MADZ_AGENT_PROTOCOL_JWT_SECRET ?? "";
	const configured = Boolean(apiKey || jwtSecret);

	/**
	 * Authenticate a request from its Authorization header value.
	 * @param {string|undefined} headerValue - The raw `Authorization` header.
	 * @returns {Promise<{ok: boolean}>} Whether the request is authorized.
	 */
	async function authenticate(headerValue) {
		if (!configured) return { ok: true };

		if (typeof headerValue !== "string" || !headerValue.startsWith("Bearer ")) {
			return { ok: false };
		}
		const token = headerValue.slice("Bearer ".length).trim();
		if (!token) return { ok: false };

		if (apiKey && safeEqual(token, apiKey)) return { ok: true };

		if (jwtSecret) {
			try {
				await jwtVerify(token, new TextEncoder().encode(jwtSecret), { algorithms: [JWT_ALG] });
				return { ok: true };
			} catch {
				return { ok: false };
			}
		}

		return { ok: false };
	}

	return { configured, authenticate };
}
