# Design

## Context

See proposal.md - Why. The `engine-transport` spec's "Transport drop" scenario requires that a dropped connection mid-turn follows abort semantics. The current `ws.on("close")` handler in `src/engine/transport.js` only decrements `connections` and clears the idle timer; it never invokes the engine's abort capability.

## Goals / Non-Goals

**Goals:**
- Invoke `engine.abort()` in the `ws.on("close")` handler so a disconnected client's in-flight turn is interrupted.
- Preserve existing close-handler behavior (decrement `connections`, clear the idle timer).
- Add a test verifying abort-on-close.

**Non-Goals:**
- No changes to engine-core abort semantics.
- No changes to the `abort` command routing or baseline restoration logic.

## Decisions

- **Call `engine.abort()` unconditionally in the close handler.** The transport already holds the `engine` capability object (passed as `options.engine` to `createEngineTransport`), and the `abort` command handler already calls `engine.abort()`. The abort is scoped to the engine's single active thread (per the `engine-core` spec), so calling it unconditionally on close is safe — it is a no-op when no turn is in flight. Alternatives considered: tracking whether a turn is in flight before aborting adds state and complexity for no benefit, since abort is already idempotent.

## Risks / Trade-offs

- [Calling abort when no turn is in flight] → Safe; `engine.abort()` is a no-op when nothing is running, per the engine-core spec.
- [Close handler throwing] → The abort call is synchronous and non-throwing; existing cleanup (clearTimeout, decrement) is preserved.
