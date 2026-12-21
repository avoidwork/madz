# Design

## Context

See proposal.md - Why. The web relay server (`src/web/sshServer.js`) currently closes a terminal session after an idle timeout. The client (`web/index.html`) writes `[disconnected]` on close with no reconnect. This change removes the server-side idle timer and adds client-side auto-reconnect.

## Goals / Non-Goals

**Goals:**
- Remove all idle-timeout logic from the server so sessions are not closed on a timer.
- Add client-side auto-reconnect with a small, capped backoff on transient WebSocket close.
- Keep the session alive until the user closes the tab or the shell exits via `/exit`.

**Non-Goals:**
- No server-side reconnect logic (the client owns the WebSocket lifecycle).
- No change to Origin validation, session cap, or PTY relay behavior.
- No new dependencies.

## Decisions

### Remove the idle timer entirely (server)
The `resetIdle` function, the `idleTimeoutMs` config read, the `ws.on("message", resetIdle)` registration, and the `resetIdle()` call are all removed. The `idleTimer` variable and its cleanup in `teardown` are removed too. The existing `ws.on("message", ...)` handler that pipes terminal input to the shell (and handles the JSON resize control frame) is preserved unchanged.

**Alternatives considered:** Increasing the timeout — rejected because it does not address the root desire to never auto-disconnect.

### Remove the unused `idleTimeoutMs` config field
Because `idleTimeoutMs` becomes unused after removing the timer, the field is removed from the `WebRelaySchema` in `src/config/schemas/webRelay.js` to avoid dead config.

### Client-side reconnect with capped exponential backoff (client)
On `ws.onclose`, the client schedules a reconnection attempt with an exponential backoff starting at ~1s and capped at a few seconds. Each attempt creates a fresh `WebSocket` to `ws://${location.host}/ws`, re-applies `binaryType = "arraybuffer"`, and re-registers the `onopen`/`onmessage`/`onclose` handlers. The `term.onData` and `term.onResize` handlers already guard on `ws.readyState === WebSocket.OPEN`, so they work unchanged across reconnects.

**Alternatives considered:** Server-side reconnect only — rejected because the reconnect logic belongs on the client, which owns the WebSocket lifecycle.

## Risks / Trade-offs

- [Infinite reconnect loop when the server is down] → Mitigation: capped exponential backoff so the client does not hammer a downed server.
- [Multiple sockets leaking on repeated reconnects] → Mitigation: each reconnect creates exactly one new socket and replaces the reference; the old closed socket is not reused.
- [Reconnect after the user intends to leave] → Mitigation: the user leaves by closing the tab (browser stops timers on unload) or typing `/exit` (shell exit closes the socket). The reconnect loop is bounded by the tab lifecycle.
