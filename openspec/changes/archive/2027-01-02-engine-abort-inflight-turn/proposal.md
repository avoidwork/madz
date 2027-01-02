# Proposal

## Why

The engine contract declares an `abort` command (`AbortCommandSchema`), but the WebSocket transport routes it to `engine.resetThreadState()`, which restores the turn baseline *after* the turn instead of interrupting an in-flight turn — the turn keeps running. The engine capability object exposes no abort method, and the optional `signal` parameter threaded through `dispatch`/`resume`/`runAgent` into `agent.stream` is never supplied by any caller. Issue #2992: the abort path was never implemented end-to-end.

## What Changes

- Add a per-turn `AbortController` to the engine's turn lifecycle in `src/engine/index.js`: `runAgent` creates one at turn start, passes its signal to `agent.stream`, links any caller-supplied signal, and clears it in a `finally` guarded against clearing a newer turn's controller.
- Expose `abort()` on the engine capability object: aborts the current turn's controller and returns `{ aborted: true }`, or `{ aborted: false }` when no turn is in flight (no-op, never throws — double abort and abort-after-completion are safe).
- Restore the turn baseline as post-abort cleanup inside the engine after the aborted stream settles (reusing `restoreTurnBaseline`), keeping the transport thin.
- **Fix transport routing** in `src/engine/transport.js`: the `abort` command calls `engine.abort()` and replies `{ type: "result", result: { aborted: <boolean> } }`; the `resetThreadState` call is removed from the abort path.
- Add unit tests for engine abort (in-flight abort ends the stream, no-op when idle, double abort, abort during clarify interrupt, abort racing completion) and transport abort routing.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `engine-core`: the "Turn dispatch" requirement's abort semantics become concrete — the engine SHALL expose an `abort()` capability that interrupts the in-flight turn via a per-turn AbortController, is a no-op when no turn is in flight, and restores the turn baseline after an aborted turn.
- `engine-transport`: the "Command routing and streaming" requirement's abort scenario becomes concrete — the transport SHALL route the `abort` command to the engine's real abort (not baseline restoration) and report whether a turn was interrupted.

## Impact

- **Code:** `src/engine/index.js` (turn lifecycle, new `abort()` capability), `src/engine/transport.js` (abort case).
- **Tests:** `tests/unit/engine/` — new abort test file; updated transport test stub and routing assertion.
- **APIs:** the engine capability object gains `abort()`; the transport's abort result frame now carries a boolean. No contract schema changes (`AbortCommandSchema` unchanged).
- **Dependencies:** none new.

## Non-goals

- Transport startup wiring (`startEngineTransport` in `index.js`, `src/engine/transportAuth.js`) — tracked separately (PR 2994 / follow-up issue).
- Outbound event validation (`validateStreamEvent` never called) — separate follow-up per issue #2992.
- Multi-session concurrent turns — the engine's single-active-thread architecture is unchanged; abort scoping relies on it.