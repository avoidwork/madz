# Proposal

## Why

The web relay (issue #2744) currently lives in a browser tab. Making it installable as a Progressive Web App gives it a standalone window, its own OS taskbar/dock entry, and a native-app feel — without shipping an Electron wrapper. PWA installability is a platform capability (manifest + service worker), so the dependency surface stays at zero.

## What Changes

- Add `web/manifest.webmanifest` (name, short_name, start_url `/`, `display: standalone`, theme/background colors, icon entries) and link it from `web/index.html`.
- Add a dependency-free icon set (`web/icons/`: 192px, 512px, maskable 512px PNGs) referenced from the manifest.
- Add `web/sw.js`, a hand-rolled service worker that caches ONLY the static-asset allowlist (`/vendor/*`, shell HTML, manifest, icons) cache-first; everything else — critically `/ws` and all non-GET requests — is network-only and never cached. Register it from `web/index.html` behind a secure-context guard.
- Handle `beforeinstallprompt` in `web/index.html`: defer the event and surface a subtle install affordance; no-op when the event never fires.
- Make the client WebSocket URL protocol-aware (`wss://` when the page is https, `ws://` otherwise) instead of hardcoding `ws://`.
- Document the Chrome install constraint: install requires HTTPS or localhost; deployments fronted by TLS must add the installed origin to `webRelay.allowedOrigins` (default `http://localhost:3000`) or the WebSocket upgrade 403s.
- Add an explicit `Content-Type: application/manifest+json` route for the manifest in `src/web/sshServer.js` if woodland's mime lookup does not already map `.webmanifest`.

## Non-goals

- TLS termination inside the relay server (deployment/reverse-proxy concern).
- Workbox or any new npm dependency.
- Changes to the WebSocket relay logic or `src/web/relay.js`.
- Offline terminal sessions — the service worker caches assets only; live sessions require the network.

## Capabilities

### New Capabilities

- `web-relay-pwa`: PWA installability of the web relay — manifest serving, static-asset-only service worker caching, install-prompt handling, and the secure-context/origin constraints that govern installation.

### Modified Capabilities

- `web-ssh-terminal`: the client WebSocket connection becomes protocol-aware (`wss://` on https pages) rather than hardcoded `ws://`, so the relay works when served over TLS.

## Impact

- **Code:** `web/index.html` (manifest link, SW registration, install prompt, protocol-aware ws URL), `src/web/sshServer.js` (manifest Content-Type route only if needed).
- **New static assets:** `web/manifest.webmanifest`, `web/sw.js`, `web/icons/*.png`.
- **Tests:** extended relay tests under `tests/unit/web/` and `tests/integration/web/`.
- **Dependencies:** none.
- **Config:** no schema change; `webRelay.allowedOrigins` documentation updated for PWA deployments.