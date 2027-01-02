# Proposal: PTY size via querystring on the web terminal WebSocket

## Why

The browser-based SSH terminal relay spawns its PTY with a hard-coded size of 80 columns by 24 rows (`src/web/sshServer.js`), and the xterm.js frontend (`web/index.html`) never communicates its fitted dimensions to the server. Users cannot control the terminal geometry without a code change, and the shell/TUI renders at the wrong size on anything other than a small window.

## What Changes

- The WebSocket upgrade querystring (`/ws?cols=<n>&rows=<n>`) now sets the PTY dimensions at spawn time.
- Server-side parsing with integer coercion and clamping: cols clamped to [20, 512], rows clamped to [5, 128] (ceilings sized for a 4K render), defaulting to 80x24 when missing, non-numeric, or NaN.
- The browser client waits for the initial `fit()` (after `document.fonts.ready`), then appends the fitted `cols`/`rows` to the WebSocket URL; an explicit page-level querystring takes precedence. Reconnects reuse the captured dimensions.
- New exported helper `parseTerminalSize` in `src/web/sshServer.js` for unit-testable parsing/clamping.
- Tests extended to assert spawn dimensions across valid, missing, invalid, and out-of-range querystrings.
- No new dependencies. No breaking changes — connections without a querystring behave exactly as before (80x24).

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `web-ssh-terminal`: The "Local PTY relay" requirement gains querystring-driven sizing — the PTY SHALL be spawned at the dimensions given by the upgrade querystring, clamped to safe bounds, defaulting to 80x24. A new requirement covers client-side dimension capture and transmission. The existing "No resize control frame" requirement is unchanged: live resize over the WebSocket remains out of scope.

## Impact

- **Code:** `src/web/sshServer.js` (connection handler, `pty.spawn` options, new `parseTerminalSize` export), `web/index.html` (WS URL construction, connect timing).
- **Tests:** existing web relay test file(s) under `tests/` extended with mocked-pty dimension assertions.
- **APIs/dependencies:** none — built-in `URL`/`URLSearchParams`; vanilla JS client.
- **Security:** querystring values are attacker-controllable input reaching `pty.spawn`; strict integer parsing and clamping prevent resource abuse. The existing Origin check remains the primary gate.

## Out of Scope

- Live resize on browser window resize (WebSocket resize message + `pty.resize`) — explicitly excluded by the existing "No resize control frame" requirement.
- Persisting terminal size across sessions.
- Browser-side automated tests for the static frontend.