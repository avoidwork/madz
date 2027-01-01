import { timingSafeEqual } from "node:crypto";
import { jwtVerify } from "jose";

// ---------------------------------------------------------------------------
// Agent Protocol — Bearer token authentication with user identity resolution
// ---------------------------------------------------------------------------
// Supports multi-user API keys (MADZ_AGENT_PROTOCOL_API_KEYS, `userId:secret`
// or `userId:secret:role` entries separated by `;`, timing-safe compare), the
// legacy single key (MADZ_AGENT_PROTOCOL_API_KEY → user "default", role
// "admin"), or an HS256 JWT verified with MADZ_AGENT_PROTOCOL_JWT_SECRET whose
// identity comes from the `sub`/`user_id` claim and role from the `role` claim
// (default "member"). Credentials come only from environment variables so they
// never land in config.yaml. When neither is configured, requests pass through
// as the unconfigured single-user identity (null user, admin role) and the
// server logs a warning at startup (the default loopback bind limits exposure).

const JWT_ALG = "HS256";

/**
 * Valid workspace roles, ordered from least to most privileged.
 */
export const ROLES = Object.freeze(["viewer", "member", "admin"]);

/**
 * Numeric weight for each role, used for hierarchy comparisons.
 */
export const ROLE_WEIGHT = Object.freeze({ viewer: 0, member: 1, admin: 2 });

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
 * Parse the multi-user API key environment variable into entries.
 *
 * Each entry is `userId:secret` or `userId:secret:role`. Malformed entries and
 * entries with an unknown role are skipped.
 *
 * @param {string} raw - The raw `MADZ_AGENT_PROTOCOL_API_KEYS` value.
 * @returns {{userId: string, secret: string, role: string}[]} Parsed entries.
 */
export function parseApiKeys(raw) {
	/** @type {{userId: string, secret: string, role: string}[]} */
	const entries = [];
	for (const part of raw.split(";")) {
		const trimmed = part.trim();
		if (!trimmed) continue;
		const segments = trimmed.split(":");
		if (segments.length < 2) continue;
		const [userId, secret, role] = segments;
		if (!userId || !secret) continue;
		const resolvedRole = role ? role : "member";
		if (!ROLES.includes(resolvedRole)) continue;
		entries.push({ userId, secret, role: resolvedRole });
	}
	return entries;
}

/**
 * Match a bearer token against the parsed API key entries.
 *
 * Every entry is compared before the result is decided so response timing does
 * not reveal which entry (if any) matched.
 *
 * @param {string} token - The bearer token to match.
 * @param {{userId: string, secret: string, role: string}[]} entries - Parsed key entries.
 * @returns {{userId: string, role: string}|null} The matched identity, or null.
 */
function matchApiKey(token, entries) {
	let match = null;
	for (const entry of entries) {
		if (safeEqual(token, entry.secret)) match = { userId: entry.userId, role: entry.role };
	}
	return match;
}

/**
 * Resolve a user identity from a verified JWT payload.
 * @param {object} payload - The verified JWT payload.
 * @returns {{userId: string, role: string}|null} The identity, or null when the
 *   token carries no identity claim or an unknown role.
 */
function identityFromJwt(payload) {
	const userId = payload.sub ?? payload.user_id;
	if (typeof userId !== "string" || !userId) return null;
	const role = payload.role ?? "member";
	if (!ROLES.includes(role)) return null;
	return { userId, role };
}

/**
 * Create the authentication middleware for the Agent Protocol server.
 *
 * The middleware extracts the bearer token from the `Authorization` header and
 * validates it against the configured API keys and/or JWT secret, resolving a
 * user identity on success. It never echoes the token or any credential
 * material in its result.
 *
 * @param {Object} [options]
 * @param {string} [options.apiKey] - Legacy single API key (defaults to env MADZ_AGENT_PROTOCOL_API_KEY).
 * @param {string} [options.apiKeys] - Multi-user keys `userId:secret[:role];...` (defaults to env MADZ_AGENT_PROTOCOL_API_KEYS).
 * @param {string} [options.jwtSecret] - HS256 signing secret (defaults to env MADZ_AGENT_PROTOCOL_JWT_SECRET).
 * @returns {{ configured: boolean, authenticate: (headerValue: string|undefined) => Promise<{ok: boolean, userId: string|null, role: string|null}> }}
 */
export function createAuthMiddleware(options = {}) {
	const apiKey = options.apiKey ?? process.env.MADZ_AGENT_PROTOCOL_API_KEY ?? "";
	const apiKeys = parseApiKeys(options.apiKeys ?? process.env.MADZ_AGENT_PROTOCOL_API_KEYS ?? "");
	const jwtSecret = options.jwtSecret ?? process.env.MADZ_AGENT_PROTOCOL_JWT_SECRET ?? "";
	const configured = Boolean(apiKey || apiKeys.length > 0 || jwtSecret);

	/**
	 * Authenticate a request from its Authorization header value.
	 * @param {string|undefined} headerValue - The raw `Authorization` header.
	 * @returns {Promise<{ok: boolean, userId: string|null, role: string|null}>}
	 *   Whether the request is authorized and the resolved identity.
	 */
	async function authenticate(headerValue) {
		if (!configured) return { ok: true, userId: null, role: "admin" };

		if (typeof headerValue !== "string" || !headerValue.startsWith("Bearer ")) {
			return { ok: false, userId: null, role: null };
		}
		const token = headerValue.slice("Bearer ".length).trim();
		if (!token) return { ok: false, userId: null, role: null };

		if (apiKey && safeEqual(token, apiKey)) {
			return { ok: true, userId: "default", role: "admin" };
		}

		if (apiKeys.length > 0) {
			const keyMatch = matchApiKey(token, apiKeys);
			if (keyMatch) return { ok: true, ...keyMatch };
		}

		if (jwtSecret) {
			try {
				const { payload } = await jwtVerify(token, new TextEncoder().encode(jwtSecret), {
					algorithms: [JWT_ALG],
				});
				const identity = identityFromJwt(payload);
				if (identity) return { ok: true, ...identity };
				return { ok: false, userId: null, role: null };
			} catch {
				return { ok: false, userId: null, role: null };
			}
		}

		return { ok: false, userId: null, role: null };
	}

	return { configured, authenticate };
}
