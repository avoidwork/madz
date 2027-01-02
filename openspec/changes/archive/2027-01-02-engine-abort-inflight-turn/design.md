# Design

## Context

See proposal.md — Why. Current state: `src/engine/index.js` `createEngine` owns the turn lifecycle (`runAgent` → `agent.stream` → `consumeStream`) and captures a turn baseline via `captureTurnBaseline` for interrupt cleanup (`src/stream/turnBaseline.js`). `dispatch`/`resume` already accept an optional `signal` that flows into `agent.stream`, but no caller supplies one. `src/engine/transport.js` routes the contract's `abort` command to `engine.resetThreadState()`. The engine owns a single active session thread; the transport is a thin adapter with no turn state.

## Goals / Non-Goals

**Goals:**
- A per-turn AbortController owned by the engine's turn lifecycle, cancelling `agent.stream` when `abort()` is called.
- `abort()` on the capability object with no-op semantics when idle and idempotent under double abort.
- Transport abort routing to the real abort, with a boolean result frame.
- Post-abort baseline restoration so the thread stays consistent (issue #2992 expected behavior).

**Non-Goals:**
- Transport startup wiring, outbound event validation, multi-session concurrency (see proposal — Non-goals).
- Changing `AbortCommandSchema` or any other contract schema.

## Decisions

1. **Per-turn controller created inside `runAgent`, stored in a closure variable.**
   `runAgent` creates `const controller = new AbortController()` at turn start, assigns it to `currentTurnController`, and passes `controller.signal` to `agent.stream`. The `finally` block clears `currentTurnController` only when it still `=== controller`, so an abort racing turn completion cannot clear a newer turn's controller.
   *Alternative considered:* one persistent controller for the engine's lifetime — rejected: a consumed AbortSignal cannot be reused, so every turn would need a fresh controller anyway, and "no in-flight turn" would lose its clean representation (null).

2. **Caller-supplied signals are linked, not replaced.**
   When `dispatch`/`resume` receive a `signal`, `runAgent` attaches `signal.addEventListener("abort", onAbort, { once: true })` forwarding to `controller.abort()`, and removes the listener in `finally`. The stream always receives the controller's signal, so `abort()` and caller signals share one cancellation path.
   *Alternative considered:* pass the caller signal straight through when present — rejected: two cancellation sources would make the "current turn" bookkeeping ambiguous.

3. **`abort()` returns `{ aborted: boolean }` and never throws.**
   `AbortController.abort()` is idempotent, so double abort is safe by construction; the boolean distinguishes "interrupted a turn" from "nothing was running" for the transport's result frame.
   *Alternative considered:* throw when idle — rejected: the transport would need an error frame for a benign race, and the spec requires a no-op.

4. **Baseline restoration happens inside the engine after the aborted stream settles, not in the transport.**
   The aborted turn leaves partial state checkpointed; `restoreTurnBaseline` (already used by `resetThreadState`) runs after `consumeStream` settles when the turn was aborted. This keeps the transport thin, guarantees cleanup exactly once per aborted turn even if the client disconnects, and matches the existing `streaming-interruption` spec's cleanup behavior. `resetThreadState` stays on the capability object for existing callers.
   *Alternative considered:* transport calls `abort()` then `resetThreadState()` — rejected: cleanup would be skipped on client disconnect and duplicated if the transport retried.

5. **Abort scoping is structural, not identifier-based.**
   The controller lives in the engine's turn lifecycle; no command field or connection state can address a turn. With one engine = one active thread (existing architecture), `abort()` can only affect the current turn — satisfying the OWASP consideration without new plumbing.

6. **Testing strategy: extract nothing; test through the public surface with a stubbed orchestrator.**
   `createEngine` is heavy, so engine abort tests mock the `../agent/deepAgents.js` module (node:test `mock.module`) with a fake agent whose `stream` yields controllable async chunks and observes the signal; the rest of the factory runs against temp dirs. Transport tests extend the existing stub-engine pattern in `tests/unit/engine/transport.test.js` with an `abort` stub and a routing assertion.
   *Alternative considered:* extracting the abort plumbing into a helper module — rejected (YAGNI/§1.4): the plumbing is ~15 lines inside `runAgent`; a module would add indirection without a second consumer.

## Risks / Trade-offs

- [Abort during a clarify interrupt] The turn is paused, not streaming; aborting the controller is harmless and the paused state stays resumable — the baseline captured at resume start is untouched. → Covered by a unit test asserting no state corruption.
- [Pre-aborted caller signal] A signal already aborted before `runAgent` starts is forwarded via the listener (fires immediately on attach), cancelling the stream at start. → Documented behavior; the turn settles like any aborted turn.
- [Mocked orchestrator drifts from real LangGraph signal semantics] `agent.stream` signal handling is LangGraph's; the engine only owns controller lifecycle. → Tests assert the engine-side contract (signal passed, abort ends consumption, controller cleared); the integration path is unchanged from existing streaming-interruption behavior.
- [coverage.txt churn] The pre-commit hook regenerates coverage; expected per AGENTS.md §6.2 — do not amend.

## Migration Plan

Pure addition + routing fix; no config, schema, or persistence changes. Rollback is a revert of the branch's commits.