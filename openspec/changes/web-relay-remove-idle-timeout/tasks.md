# Tasks

## 1. Remove idle-timeout logic from the server

- [x] 1.1 Remove the `idleTimeoutMs` config read, the `idleTimer` variable, the `resetIdle` function, the `ws.on("message", resetIdle)` registration, the `resetIdle()` call, and the `idleTimer` cleanup in `teardown` from `src/web/sshServer.js`, and verify the file no longer references `idleTimeoutMs` or `resetIdle` (grep returns no matches)
- [x] 1.2 Remove the `idleTimeoutMs` field from the `WebRelaySchema` in `src/config/schemas/webRelay.js`, and verify `tests/unit/config/schemas/webRelay.test.js` no longer references it
- [x] 1.3 Update `tests/unit/web/sshServer.test.js` to reflect that no idle timer is set (remove any idle-timeout assertions) and verify the sshServer unit tests pass

## 2. Add client-side auto-reconnect

- [x] 2.1 Replace the `ws.onclose` handler in `web/index.html` with reconnect logic that re-establishes the WebSocket with a capped exponential backoff, and verify the HTML contains no `[disconnected]` write on transient close and the reconnect logic is present
- [x] 2.2 Verify the terminal frontend still loads and the reconnect logic does not break the existing `onopen`/`onmessage`/`onData`/`onResize` handlers (lint passes)

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
