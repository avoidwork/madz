# Proposal

## Why

The web terminal resize mechanism is broken: the `resize` handler in `src/web/sshServer.js` never works, and the whole setup results in the resize message being delivered to the user input panel as if the user typed it — polluting the terminal. This is a removal, not a repair.

## What Changes

- **BREAKING**: Remove the `resize` control-frame handling in the `ws.on("message", ...)` handler in `src/web/sshServer.js`. The JSON `{type:"resize"}` branch that calls `shell.resize` is removed so the message handler no longer intercepts or misroutes resize frames; all incoming data is written to the shell as raw input.
- Remove the client-side resize frame sender in `web/index.html`: the `term.onResize` handler that sends the JSON `{type:"resize", cols, rows}` frame over the websocket, along with its wiring.
- Remove any related resize plumbing in the web relay that contributes to the resize message being delivered to the user input panel as typed input.
- Update the unit test that asserts resize handling, and update the OpenSpec spec delta to document that no resize control message is sent or processed.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-ssh-terminal`: The system no longer sends or processes a resize control message over the WebSocket relay. The terminal simply does not resize; no resize frame is routed to the user input panel as typed input. The client-side visual refit of the terminal to the browser window is preserved and unchanged.

## Impact

- `src/web/sshServer.js` — remove the resize branch from the `ws.on("message", ...)` handler.
- `web/index.html` — remove the `term.onResize` resize frame sender.
- `tests/unit/web/sshServer.test.js` — update the resize-handling test and remove the now-unused `resize` method from the PTY mock.
- No new dependencies. No API surface changes beyond the removed resize control frame.

## Non-goals

- Not repairing the resize mechanism; it is removed entirely.
- Not changing the client-side visual refit (`fitTerminal`, `ResizeObserver`, window resize listener) that re-fits the terminal to the browser window.
- Not changing the PTY spawn dimensions or any other terminal relay behavior.
