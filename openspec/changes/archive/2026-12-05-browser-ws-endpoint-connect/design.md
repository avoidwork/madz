# Design

## Context

See proposal.md — Why. The browser tool's single launch point is `launchBrowser()` in `src/tools/browser/browser.js`, which dynamically imports `puppeteer-core` and calls `puppeteer.launch()` with `executablePath` from `resolveChromiumPath()`. That helper already establishes the project's env-var resolution pattern (`CHROMIUM_PATH` → container default → `PUPPETEER_EXECUTABLE_PATH`). The launch factory is injectable: `src/tools/browser/index.js` calls `options.launchBrowser({ timeout })`, and `src/tools/poppy/browser.js` defaults to the real one, so a connect-mode change propagates to the Poppy tool automatically. `puppeteer-core` ^25.18.1 and `puppeteer` ^25.19.0 are already pinned in `package.json`.

## Goals / Non-Goals

**Goals:**
- Route `launchBrowser()` to `puppeteer.connect({ browserWSEndpoint })` when `BROWSER_WS_ENDPOINT` is set, leaving the launch path byte-for-byte unchanged when unset.
- Validate the endpoint scheme (`ws://`/`wss://`) before connecting.
- Surface unreachable-endpoint failures as clear, actionable errors.

**Non-Goals:**
- No config schema change (env-only, per the `CHROMIUM_PATH` precedent).
- No retry or fallback to local launch on connect failure.
- No Playwright `connectOverCDP` path.

## Decisions

1. **Env-only resolution via a `resolveBrowserWSEndpoint()` helper.** Mirrors `resolveChromiumPath()`'s pattern and keeps deployment plumbing out of server-side policy config (`src/config/schemas/browser.js`). Alternative considered: adding `browser.wsEndpoint` to `BrowserSchema` — rejected because the schema is policy the model must not widen, and the endpoint is deployment plumbing.
2. **`puppeteer.connect()` over Playwright `connectOverCDP`.** Both speak CDP over the same WebSocket; Puppeteer is already wired into the browser tool, so it is the lower-friction path with zero new dependencies.
3. **Branch inside `launchBrowser()`, not at the call sites.** `index.js` and `poppy/browser.js` consume the launch factory by injection; a single branch in `browser.js` propagates everywhere with no call-site changes.
4. **Scheme validation before connect.** The endpoint is attacker-influenceable deployment input; rejecting non-`ws`/`wss` values early produces a clear error instead of an opaque puppeteer failure.
5. **Error wrapping without leaking the endpoint.** Connect failures are re-thrown with a message naming `BROWSER_WS_ENDPOINT`; the endpoint value itself is never logged (debug port is a full remote-control surface).

## Risks / Trade-offs

- [Remote browser is trusted-session-capable] → The debug port must only be reachable via loopback forwarding (socat/SSH tunnel); never expose it unauthenticated. Documented in the tool docs.
- [Connect failure has no fallback] → Intentional: silently falling back to a fresh headless profile would mask the misconfiguration the user is trying to avoid. The error names the env var so the fix is obvious.
- [Chrome binds `--remote-debugging-port` to 127.0.0.1 only] → Host-side caveat documented: a forwarder (socat) or SSH tunnel is required to reach it from the container.
- [Test isolation for env-var reads] → Tests set and restore `process.env.BROWSER_WS_ENDPOINT` per case, following the existing `node:test` conventions.