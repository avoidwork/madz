/**
 * PWA static-asset caching policy for the web relay.
 *
 * Single source of truth for which requests the service worker may cache.
 * The allowlist (not a blocklist) structurally guarantees that the
 * WebSocket endpoint (/ws), non-GET requests, and any path outside the
 * allowlist are never cached.
 *
 * NOTE: `web/sw.js` is a buildless browser script and cannot import this
 * module. Its inlined copy of these constants and the predicate below MUST
 * be kept byte-identical in behavior; `tests/unit/web/sw.test.js` enforces
 * that the two stay in sync by evaluating both and comparing results.
 */

/** Exact-match static paths the service worker may cache. */
export const EXACT_PATHS = Object.freeze(["/", "/index.html", "/manifest.webmanifest"]);

/** Path prefixes whose contents the service worker may cache. */
export const PREFIXES = Object.freeze(["/vendor/", "/icons/"]);

/**
 * Decide whether a request is a cacheable static asset.
 * @param {string} method - The HTTP method.
 * @param {string} pathname - The URL pathname (no query, no origin).
 * @returns {boolean} True when the request may be served from / stored in cache.
 */
export function isCacheable(method, pathname) {
	if (method !== "GET") return false;
	if (EXACT_PATHS.includes(pathname)) return true;
	return PREFIXES.some((prefix) => pathname.startsWith(prefix));
}
