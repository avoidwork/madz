# Tasks

## 1. Manifest and icons

- [x] 1.1 Create `web/manifest.webmanifest` with name, short_name, start_url `/`, display `standalone`, theme/background colors, and icons entries (192, 512, maskable 512). Verify: file is valid JSON with all required fields.
- [x] 1.2 Generate PNG icons (192×192, 512×512, maskable 512×512 with 80% safe zone) into `web/icons/` via a throwaway dependency-free Node script. Verify: files exist and are valid PNGs of the declared dimensions.
- [x] 1.3 Verify woodland serves `/manifest.webmanifest` with a usable Content-Type; if not `application/manifest+json`, add an explicit route in `src/web/sshServer.js`. Verify: integration test asserts GET /manifest.webmanifest returns 200 with the manifest JSON and required fields.

## 2. Service worker

- [x] 2.1 Create `web/sw.js`: versioned cache, cache-first for the static-asset allowlist (`/vendor/*`, `/`, `/index.html`, `/manifest.webmanifest`, `/icons/*`), network-only for everything else (including `/ws` and non-GET), old-cache cleanup on activate. Verify: GET /sw.js returns 200 JavaScript (integration test).
- [x] 2.2 Register the service worker in `web/index.html` behind `"serviceWorker" in navigator` and `window.isSecureContext` guards. Verify: index.html contains the guarded registration; relay unaffected when skipped.

## 3. Client install affordance and protocol-aware WebSocket

- [x] 3.1 Add `beforeinstallprompt` handling to `web/index.html`: defer the event, show a subtle install button that calls `prompt()`, no-op when the event never fires. Verify: index.html contains the deferred-event handling and install button.
- [x] 3.2 Replace the hardcoded `ws://` with a protocol-aware URL (`wss://` on https pages). Verify: index.html no longer hardcodes `ws://`; served HTML reflects the protocol-aware connect logic.
- [x] 3.3 Document the HTTPS/localhost install requirement and the `webRelay.allowedOrigins` caveat in the `webRelay` schema docs (`src/config/schemas/webRelay.js`). Verify: schema JSDoc/comments state the constraint.

## 4. Tests and verification

- [x] 4.1 Add unit/integration tests following existing relay test patterns: manifest served with required fields, SW script served, manifest link tag present in served HTML, SW caching policy excludes `/ws` and non-GET. Verify: new tests pass under `node --test`.
- [x] 4.2 Run lint and coverage. Verify: `npm run lint` and `npm run coverage` pass with coverage maintained.