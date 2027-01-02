# Proposal

## Why

A transport connection drop mid-turn does not abort the in-flight turn. The `ws.on("close")` handler in `src/engine/transport.js` only decrements the connection count and clears the idle timer; it never invokes the engine's abort capability. This violates the `engine-transport` spec's "Transport drop" scenario, which requires a dropped connection mid-turn to follow abort semantics so the thread remains consistent for reconnection.

## What Changes

- In `src/engine/transport.js`, the `ws.on("close")` handler will invoke `engine.abort()` in addition to decrementing `connections` and clearing the idle timer.
- The abort is scoped to the engine's single active thread (per the `engine-core` spec), so it is safe to call unconditionally on close — it is a no-op when no turn is in flight.
- Add a test verifying that a transport connection drop mid-turn triggers `engine.abort()`.
- Update the `engine-transport` spec delta for the "Transport drop" scenario to reflect abort-on-close behavior.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `engine-transport`: The "Transport drop" scenario now requires that a dropped connection mid-turn invokes the engine's abort capability, interrupting the in-flight turn.

## Impact

- `src/engine/transport.js` — the `ws.on("close")` handler.
- `openspec/specs/engine-transport/spec.md` — "Transport drop" scenario.
- Tests in `tests/unit/engine/` mirroring the transport module.

## Non-goals

- No changes to engine-core abort semantics.
- No changes to the `abort` command routing or baseline restoration logic.
- No new configuration, environment variables, or secrets.
