# Proposal

## Why

The web relay's PTY is spawned at 80x24 (the xterm default) and never resized to the browser's actual grid, so the Ink TUI renders at 80 columns while the browser viewport is wider — lines wrap and the terminal looks squished. The resize control frame (#2749) stops the JSON from leaking into user input, but the dimensions never reach the PTY: the client only sends a frame when the grid *changes*, and the initial fit happens before the WebSocket opens, so no frame is ever sent for the startup size.

## What Changes

- The browser client sends a resize control frame immediately after the WebSocket opens, carrying the currently fitted grid (`term.cols`/`term.rows`), so the PTY is resized to the real viewport on connect — not just on subsequent window resizes.
- The relay's resize handler skips the `shell.resize()` call when the incoming dimensions equal the PTY's current dimensions (no-op guard), avoiding a redundant SIGWINCH on every connect.
- The existing `term.onResize` live-resize path is unchanged.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `web-ssh-terminal`: The "No resize control frame is sent or processed" requirement (added by the #2737 removal) is superseded — resize control frames are again sent and processed, now correctly: the client sends the fitted grid on open and on every subsequent resize, and the relay applies it to the PTY with a no-op guard for unchanged dimensions.

## Impact

- `web/index.html` — send a resize frame in `ws.onopen`.
- `src/web/sshServer.js` — no-op guard in the resize control-frame branch.
- `tests/unit/web/sshServer.test.js` — cover the no-op guard.
- No config, API, or dependency changes.

## Non-goals

- No change to the querystring initial-size path (`/ws?cols=&rows=`) or its clamping.
- No change to the Ink TUI's own resize handling (SIGWINCH → `useWindowSize` already works).
- No change to reconnect behavior beyond the frame sent on each open.