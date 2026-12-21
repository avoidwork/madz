# Proposal

## Why

The web relay server closes a terminal session after an idle timeout (`idleTimeoutMs`, default 300000ms), forcibly tearing down a user's session even when they intend to keep working. The desired behavior is to keep the session alive indefinitely and reconnect automatically on any transient drop, letting the user exit explicitly by closing the tab or typing `/exit`.

## What Changes

- Remove the idle-timeout logic in `src/web/sshServer.js` (the `resetIdle` function, the `idleTimeoutMs` config read, the `ws.on("message", resetIdle)` registration, and the `resetIdle()` call) so sessions are not closed on a timer.
- Remove the now-unused `idleTimeoutMs` field from the `WebRelaySchema` in `src/config/schemas/webRelay.js`.
- Add client-side auto-reconnect in `web/index.html`: on `ws.onclose`, re-establish the WebSocket connection with a small exponential backoff instead of writing `[disconnected]`.
- Keep the session alive until the user closes the tab or the shell exits via `/exit`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-ssh-terminal`: The "Idle session timeout" requirement is removed (sessions are no longer closed on a timer), and a new "Client auto-reconnect" requirement is added (the browser client re-establishes the WebSocket with backoff on a transient close).

## Impact

- `src/web/sshServer.js` — remove idle-timeout logic.
- `src/config/schemas/webRelay.js` — remove the unused `idleTimeoutMs` field.
- `web/index.html` — add client-side auto-reconnect with backoff.
- `tests/unit/web/sshServer.test.js` — update to reflect no idle timer.
- `tests/unit/config/schemas/webRelay.test.js` — remove the `idleTimeoutMs` default test.

## Non-goals

- No new dependencies (reconnect is plain browser WebSocket code).
- No server-side reconnect logic (the client owns the WebSocket lifecycle).
- No change to Origin validation, session cap, or PTY relay behavior.
