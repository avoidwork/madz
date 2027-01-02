# Tasks

## 1. Refactor idle-timer handling

- [x] 1.1 Refactor `src/engine/transport.js` to use a single idle timer per connection: create one `idleTimer` on connection open, reset (clear and re-arm) it on each `pong` and each `message`, and clear it on connection close. Remove the redundant `rearm` timeout and `ws.once("close")` listener inside the `ws.on("message")` handler. Verify the existing transport tests still pass.
- [x] 1.2 Add a regression test in `tests/unit/engine/transport.test.js` verifying that a single idle timer is active per connection and that activity (message/pong) resets it, and that the connection closes with code 1001 after `idleTimeoutMs` of inactivity. Verify the new test passes.

## Workflow follow-up

- Archive the change after implementation is complete.
- Verify the archived result.
