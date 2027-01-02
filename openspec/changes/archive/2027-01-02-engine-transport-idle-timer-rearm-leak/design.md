# Design

## Context

See proposal.md - Why. The current `src/engine/transport.js` creates an `idleTimer` on connection open, clears it on `pong` and `message`, but then creates a new `rearm` timeout and a new `ws.once("close")` listener inside the `message` handler on every message — never clearing the previous ones. This leaks one timer and one close listener per message.

## Goals / Non-Goals

**Goals:**
- A single idle timer per connection, reset on each message and pong.
- Clear the idle timer on connection close.
- Remove the per-message `rearm` timeout and `ws.once("close")` listener.
- Preserve the idle-timeout close behavior (code 1001) and the abort-on-close behavior.

**Non-Goals:**
- No changes to command routing, authentication, origin allowlisting, session limits, or the engine contract.
- No config schema changes.

## Decisions

**Single idle timer per connection, re-armed on activity.**
On connection open, create one `idleTimer`. On each `pong` and each `message`, clear the existing `idleTimer` and re-arm it with a fresh `setTimeout(() => ws.close(1001, "Idle timeout"), idleTimeoutMs)`. A single `ws.on("close")` listener clears the idle timer and continues to invoke `engine.abort()`.

**Re-arm after the command completes.**
The re-arm must occur in the `.finally()` of `handleCommand`, not synchronously at the start of the message handler. This ensures a long-running command is not cut off by the idle timer while it is still processing. Alternative considered: re-arming synchronously at message receipt — rejected because it would close the socket mid-command if the command takes longer than `idleTimeoutMs`.

**Single close listener.**
The existing `ws.on("close")` handler already clears `idleTimer` and calls `engine.abort()`. It is retained as the single close listener; the per-message `ws.once("close")` is removed.

## Risks / Trade-offs

- [Re-arm timing] → Re-arm in `.finally()` so the idle window starts after the command completes, not at receipt.
- [Idle timer firing after close] → The single `close` listener clears the idle timer, so it cannot fire after the socket is closed.
- [Abort-on-close regression] → The `close` handler still calls `engine.abort()`; covered by the existing "aborts the in-flight turn when a connection drops mid-turn" test.
