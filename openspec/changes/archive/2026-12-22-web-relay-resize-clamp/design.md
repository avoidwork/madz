# Design

## Context

The web relay (`src/web/sshServer.js`) spawns a login shell as a node-pty PTY at the dimensions parsed from the upgrade querystring, defaulting to 80x24. The browser client (`web/index.html`) fits xterm.js to the viewport via the FitAddon after `document.fonts.ready`, then opens the WebSocket with the fitted grid in the querystring — but only when the page URL carries no explicit `cols`/`rows` override does the fitted grid reach the querystring; otherwise the PTY spawns at 80x24.

PR #2749 added a JSON resize control frame path: `term.onResize` on the client sends `{"type":"resize","cols":N,"rows":N}`, and the relay intercepts it, clamps via `parseTerminalSize`, and calls `shell.resize()`. Two gaps remain:

1. **No frame on connect.** `term.onResize` fires only when the grid *changes*. The initial fit happens before the WebSocket exists, so the startup size is never sent. The PTY stays at its spawn size (80x24 by default) while the browser renders a wider grid — the Ink TUI wraps at 80 columns and the terminal looks squished.
2. **Redundant resize on connect.** Even if a frame were sent on open, calling `shell.resize()` with the PTY's current dimensions sends a pointless SIGWINCH.

## Decisions

### Decision 1: Send the resize frame from `ws.onopen`, not from the fit

The client sends `{"type":"resize","cols":term.cols,"rows":term.rows}` inside `ws.onopen`. This is the single point where the fitted grid is guaranteed current and the socket is guaranteed open. It covers both the querystring-override case (frame corrects the PTY to the real grid) and the default case (frame moves the PTY from 80x24 to the fitted grid).

Alternative considered: always put the fitted grid in the querystring. Rejected — the querystring path already exists for explicit overrides and the onopen frame is simpler and race-free (the fit may still be settling when the socket opens).

### Decision 2: No-op guard in the relay

The relay's resize branch compares the clamped dimensions against the PTY's current `cols`/`rows` (tracked in a closure variable updated at spawn and on every successful resize) and skips `shell.resize()` when they match. This keeps connect-time behavior clean: the frame is still consumed (never written to the shell), but no SIGWINCH is emitted for a no-op.

Alternative considered: rely on node-pty to no-op internally. Rejected — node-pty's resize unconditionally issues the TIOCSWINSZ ioctl; the guard is one comparison and makes the intent explicit.

### Decision 3: Keep the existing clamp path

Resize frames continue to flow through `parseTerminalSize` for clamping (20–512 cols, 5–128 rows). The guard runs after clamping, so a frame that clamps to the current size is also a no-op.

## Risks / Trade-offs

- **Race between fit and open:** if the fit changes between `onopen` and the first user resize, `term.onResize` fires and sends the updated grid — self-correcting.
- **Reconnect:** each reconnect sends a fresh frame from `ws.onopen`, so a dropped connection re-syncs the PTY to the current grid. The captured `termCols`/`termRows` querystring values are unchanged.
- **Spec churn:** the `web-ssh-terminal` spec currently forbids resize frames (from the #2737 removal). This change supersedes that requirement; the delta spec replaces it.