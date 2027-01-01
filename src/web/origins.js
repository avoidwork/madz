/**
 * Shared Origin allowlist helpers for the consolidated web server.
 *
 * Every route family on the web server (terminal, sandbox, AG-UI, Agent
 * Protocol) validates the request `Origin` against the single
 * `webRelay.allowedOrigins` list. This module is the one place that knows
 * how that list is resolved and how a request Origin is checked, so the
 * rule cannot drift between families.
 */

/** Fallback allowlist used when `webRelay.allowedOrigins` is unset. */
export const DEFAULT_ALLOWED_ORIGINS = ["http://localhost:3000"];

/**
 * Resolve the effective Origin allowlist from the `webRelay` config section.
 * @param {{ allowedOrigins?: string[] }} [webRelay] - The `webRelay` config section.
 * @returns {string[]} The allowlist, never empty.
 */
export function resolveAllowedOrigins(webRelay) {
	return webRelay?.allowedOrigins ?? DEFAULT_ALLOWED_ORIGINS;
}

/**
 * Check whether an Origin header value is in the allowed origins list.
 * This is the primary defense against cross-site WebSocket hijacking (CSWSH)
 * and cross-origin reads on the HTTP route families.
 * @param {string | undefined} origin - The request Origin header value.
 * @param {string[]} allowedOrigins - The configured allowed origins.
 * @returns {boolean} True when the origin is allowed.
 */
export function isOriginAllowed(origin, allowedOrigins) {
	return allowedOrigins.includes(origin);
}

/**
 * Write CORS response headers when the request Origin is allowlisted.
 * Writes nothing when the Origin is absent or not allowlisted, so the
 * browser blocks the cross-origin read.
 * @param {import("node:http").ServerResponse} res - The response.
 * @param {import("node:http").IncomingMessage} req - The request.
 * @param {string[]} allowedOrigins - The resolved allowlist.
 * @param {string} methods - Value for Access-Control-Allow-Methods.
 */
export function applyCorsHeaders(res, req, allowedOrigins, methods) {
	const origin = req.headers.origin;
	if (!isOriginAllowed(origin, allowedOrigins)) return;
	res.setHeader("Access-Control-Allow-Origin", origin);
	res.setHeader("Access-Control-Allow-Methods", methods);
	res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
	res.setHeader("Access-Control-Max-Age", "86400");
}
