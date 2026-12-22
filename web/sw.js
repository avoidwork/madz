// madz relay service worker — PWA static-asset caching only.
//
// Security constraint: this worker caches ONLY the static-asset allowlist
// below. The WebSocket endpoint (/ws), all non-GET requests, and every path
// outside the allowlist go straight to the network and are never cached.
// The allowlist (not a blocklist) makes that guarantee structural.

const CACHE = "madz-relay-v1";

// Exact-match static paths (plus the /vendor/ and /icons/ prefixes).
const EXACT_PATHS = ["/", "/index.html", "/manifest.webmanifest"];
const PREFIXES = ["/vendor/", "/icons/"];

/**
 * Decide whether a request is a cacheable static asset.
 * @param {string} method - The HTTP method.
 * @param {string} pathname - The URL pathname (no query, no origin).
 * @returns {boolean} True when the request may be served from / stored in cache.
 */
function isCacheable(method, pathname) {
	if (method !== "GET") return false;
	if (EXACT_PATHS.includes(pathname)) return true;
	return PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

self.addEventListener("install", (event) => {
	event.waitUntil(
		caches.open(CACHE).then(() => self.skipWaiting()),
	);
});

self.addEventListener("activate", (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
			)
			.then(() => self.clients.claim()),
	);
});

self.addEventListener("fetch", (event) => {
	const url = new URL(event.request.url);
	// Same-origin static assets only. Cross-origin requests are never touched.
	if (url.origin !== self.location.origin) return;
	if (!isCacheable(event.request.method, url.pathname)) return;

	// Cache-first for static assets; fall back to the network and store.
	event.respondWith(
		caches.match(event.request).then((cached) => {
			if (cached) return cached;
			return fetch(event.request).then((response) => {
				if (response.ok) {
					const copy = response.clone();
					caches.open(CACHE).then((cache) => cache.put(event.request, copy));
				}
				return response;
			});
		}),
	);
});