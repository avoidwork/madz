/**
 * Shared Origin allowlist helpers for the consolidated web server.
 *
 * `webRelay.allowedOrigins` is the single Origin allowlist for the whole web
 * surface. HTTP CORS is enforced by woodland itself — the list is handed to
 * `woodland({ origins })`, which validates the Origin, sets the
 * Access-Control-* headers, and answers preflight OPTIONS. This module only
 * covers what woodland cannot: the WebSocket upgrade path, which `ws` handles
 * outside woodland's request pipeline.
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
 * Used on the WebSocket upgrade path, where woodland's CORS handling does not
 * apply. This is the primary defense against cross-site WebSocket hijacking
 * (CSWSH).
 * @param {string | undefined} origin - The request Origin header value.
 * @param {string[]} allowedOrigins - The configured allowed origins.
 * @returns {boolean} True when the origin is allowed.
 */
export function isOriginAllowed(origin, allowedOrigins) {
	return allowedOrigins.includes(origin);
}
