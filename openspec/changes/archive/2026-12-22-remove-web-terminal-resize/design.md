# Design

## Context

See proposal.md - Why. The web terminal resize mechanism spans two files: the server-side relay (`src/web/sshServer.js`) and the browser client (`web/index.html`). The `ws.on("message", ...)` handler in the relay currently distinguishes a JSON `{type:"resize"}` control frame from raw terminal input by checking `data.startsWith("{")`, parsing it, and calling `shell.resize(msg.cols, msg.rows)`. The client's `term.onResize` handler sends that JSON frame over the websocket. The mechanism is broken and must be removed entirely.

## Goals / Non-Goals

**Goals:**
- Remove the resize control-frame branch from the relay's message handler so all incoming data is written to the shell as raw input.
- Remove the client-side resize frame sender so no `{type:"resize"}` frame is emitted.
- Ensure no resize message is routed to the user input panel as typed input.

**Non-Goals:**
- Not repairing the resize mechanism.
- Not changing the client-side visual refit (`fitTerminal`, `ResizeObserver`, `window.addEventListener("resize", ...)`), which re-fits the terminal to the browser window and is unrelated to the broken control frame.
- Not changing the PTY spawn dimensions or any other terminal relay behavior.

## Decisions

- **Remove the resize branch entirely rather than guard it.** The issue is a removal, not a repair. Keeping a partial guard would leave dead code and the misrouting risk. After removal, the message handler is a single `shell.write(data)` call.
- **Remove the JSON-parsing `try/catch` and `data.startsWith("{")` guard.** These existed only to distinguish the resize control frame. With the frame gone, no input needs to be treated specially; all data is raw terminal input.
- **Preserve the client-side visual refit.** The `term.onResize` handler is the control-frame sender and is removed. The `fitTerminal`/`ResizeObserver`/window-resize wiring is the visual refit and is kept, since the spec's "Terminal refits on window resize" requirement is unchanged.
- **Update the unit test to reflect the new behavior.** The existing "handles a resize control message" test asserts `shell.resize` is called. With the branch removed, a JSON resize frame is now written to the shell as raw input. The test is updated accordingly, and the now-unused `resize` method in the PTY mock is removed.

## Risks / Trade-offs

- [The terminal no longer resizes to match the browser window] → This is the intended behavior per the issue; the visual refit still re-fits the rendered terminal, but the PTY stays at its spawn dimensions. No misrouted input.
- [Removing the JSON guard could change how a literal `{...}` typed by the user is handled] → Previously a JSON-looking string starting with `{` was parsed and, if not a resize frame, written as raw input. After removal, all such input is written as raw input, which is the correct behavior for typed input.

## Migration Plan

No deployment or rollback complexity. The change is a removal in two files plus a test update; it ships with the PR.

## Open Questions

None.
