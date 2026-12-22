# Design

## Context

See proposal.md — Why. The relay server (`src/web/sshServer.js`) serves the frontend from `web/` via woodland (`app.files("/", WEB_DIR)`); the client (`web/index.html`) is a self-contained xterm.js page that hardcodes `ws://${location.host}/ws` (line 39). Static assets under `web/vendor/` are bundled air-gapped. Origin validation on WebSocket upgrade defaults to `http://localhost:3000` (`src/config/schemas/webRelay.js`). Chrome's install criteria require a secure context (HTTPS or localhost) plus a manifest and a service worker with a fetch handler.

## Goals / Non-Goals

**Goals:**
- Zero new npm dependencies.
- Structurally guarantee that session/WebSocket traffic is never cached (allowlist, not blocklist).
- Keep the service worker a plain, buildless script served from the same static directory.

**Non-Goals:**
- TLS termination in the relay (deployment concern).
- Offline terminal sessions.
- Any change to the WebSocket relay logic or PTY handling.

## Decisions

1. **Hand-rolled service worker over workbox.** The cacheable surface is a handful of static paths; workbox's runtime machinery is unnecessary weight. Alternative rejected: `workbox-*` packages (new dependencies, build step).

2. **Allowlist caching.** `web/sw.js` caches only: `/vendor/*`, `/`, `/index.html`, `/manifest.webmanifest`, `/icons/*`. Every other request — including `/ws` and all non-GET methods — goes straight to the network. This makes the security requirement ("never cache session traffic") structural rather than a filtering rule that could drift. Alternative rejected: blocklist of session paths (fragile, fails open).

3. **Versioned cache with activation cleanup.** Cache name carries a version constant; `activate` deletes caches not matching the current version. Keeps updates deterministic without a background-sync queue.

4. **Manifest Content-Type.** Woodland's mime lookup is verified during implementation. If `.webmanifest` is not mapped to `application/manifest+json`, add an explicit route in `createSshWebServer` before `app.files("/")` that serves the file with the correct header. Chrome accepts `application/manifest+json` and `text/javascript`-adjacent JSON types; the explicit route is the deterministic path.

5. **Icons generated once, committed as PNGs.** A throwaway Node script (zlib deflate + CRC32, no dependencies) emits valid PNGs at 192×192, 512×512, and a maskable 512×512 (content within the inner 80% safe zone) into `web/icons/`. The script is not committed; the PNGs are static assets. Alternative rejected: SVG-only icons (Chrome requires PNG for install criteria on some platforms) or an image library dependency.

6. **Protocol-aware WebSocket URL.** `web/index.html` selects `${location.protocol === "https:" ? "wss" : "ws"}`. This is the only client change needed to support a TLS-fronted deployment. Alternative rejected: adding TLS to the relay server itself (scope creep, certificate management).

7. **Registration guard.** SW registration runs only when `"serviceWorker" in navigator` and `window.isSecureContext`. On insecure non-localhost origins the relay behaves exactly as today — graceful degradation, no errors.

8. **Install affordance.** `beforeinstallprompt` is deferred (`preventDefault`) and stored; a small fixed-position button appears and calls `prompt()`. When the event never fires, no UI changes.

## Risks / Trade-offs

- [Woodland may serve `.webmanifest` with an unusable Content-Type] → Verified in implementation; explicit route added if needed.
- [Installed PWA origin not in `webRelay.allowedOrigins` → WebSocket upgrade 403s] → Documented in the proposal and in `webRelay` schema docs; operators must add the installed origin.
- [Stale cache after deploy] → Versioned cache name + activation cleanup; shell HTML is revalidated network-first on navigation requests.
- [SW caching the shell HTML could serve a stale UI] → Shell HTML (`/`, `/index.html`) is cached but the cache is versioned and cleaned on every SW update, and the SW itself updates on deploy.
- [Chrome install on non-localhost HTTP origins silently unavailable] → Documented constraint; registration guard prevents errors.

## Migration Plan

Purely additive static assets plus small client edits — no data migration, no config change. Rollback is reverting the commit; the manifest/SW/icons simply stop being served.