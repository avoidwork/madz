# Proposal

## Why

The engine WebSocket transport in `src/engine/transport.js` leaks timers and close listeners across inbound messages. Each inbound message creates a new `rearm` timeout and a new `ws.once("close")` listener without clearing the previous ones, so the idle timeout is not reliably reset and listeners accumulate per message. This is a real defect in the transport added by the headless engine PRs.

## What Changes

- Refactor the idle-timer handling in `src/engine/transport.js` to a single idle timer per connection.
- Reset (clear and re-arm) the idle timer on each inbound message and each pong.
- Clear the idle timer on connection close.
- Remove the redundant `rearm` timeout and `ws.once("close")` listener created inside the `ws.on("message")` handler.
- Add a regression test verifying a single idle timer per connection and that activity resets it.

## Capabilities

### New Capabilities

None. This is a pure implementation refactor: the spec-level behavior (idle timeout closes the connection with code 1001) is unchanged.

### Modified Capabilities

None. No spec-level behavior changes.

## Impact

- `src/engine/transport.js` — refactor the idle-timer handling.
- `tests/unit/engine/transport.test.js` — add a regression test for the idle-timer behavior.

## Non-goals

- No changes to the engine contract, command routing, authentication, or origin allowlisting.
- No changes to config schema or env-var handling.
- No changes to the abort-on-close semantics.
