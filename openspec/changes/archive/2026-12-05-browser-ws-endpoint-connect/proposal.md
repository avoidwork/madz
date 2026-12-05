# Proposal

## Why

The `browser` tool always launches the container's own headless Chromium with a fresh, empty profile — no extensions, no logged-in sessions. OAuth flows and bot-protected sites fail or require repeated manual logins. The host browser carries the user's real profile, extensions, and logged-in sessions, so connecting to it over the DevTools Protocol makes those flows work instead of hitting a fresh headless profile every time.

## What Changes

- Add a `BROWSER_WS_ENDPOINT` environment variable read by the browser tool.
- Add a `resolveBrowserWSEndpoint()` helper in `src/tools/browser/browser.js` that reads the env var, validates the `ws://`/`wss://` scheme, and returns `null` when unset.
- Branch `launchBrowser()`: when the endpoint resolves, call `puppeteer.connect({ browserWSEndpoint })` instead of `puppeteer.launch()`; when unset, current behavior is unchanged.
- Wrap the connect call so an unreachable endpoint throws a clear error naming `BROWSER_WS_ENDPOINT`, logged via the existing `logger`.
- Add connect-mode unit tests and document the env var plus the socat/SSH-tunnel caveat.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `browser-automation`: the browser launch requirement gains a remote-connect mode — when `BROWSER_WS_ENDPOINT` is set, the tool connects to a remote browser over the DevTools Protocol WebSocket instead of launching a local Chromium; the endpoint must be scheme-validated and never logged.

## Impact

- **Code:** `src/tools/browser/browser.js` (new helper + connect branch in `launchBrowser`), `tests/unit/tools/browser.test.js` (new cases), browser tool docs.
- **Dependencies:** none new — `puppeteer-core` ^25.18.1 and `puppeteer` ^25.19.0 are already pinned in `package.json`.
- **Systems:** `src/tools/browser/index.js` and `src/tools/poppy/browser.js` consume `launchBrowser` via injection, so connect mode propagates automatically with no changes.
- **Security:** the DevTools debug port is a full remote-control surface; it must only be reachable via loopback forwarding (socat/SSH tunnel) and never exposed unauthenticated. The endpoint is read from `process.env` only — never persisted or logged.

## Non-goals

- No config schema change — `BROWSER_WS_ENDPOINT` stays env-only, matching the `CHROMIUM_PATH` precedent.
- No Playwright `connectOverCDP` path — Puppeteer is already wired into the browser tool.
- No retry or automatic fallback to local launch when the remote endpoint is unreachable.
- No integration test against a real host browser (requires a host browser; not runnable in CI).