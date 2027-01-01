# Tasks

## 1. Engine abort capability (src/engine/index.js)

- [ ] 1.1 Add per-turn AbortController lifecycle to `runAgent`: create the controller at turn start, store it as the current turn's controller, pass its signal to `agent.stream`, link any caller-supplied signal via an abort listener removed in `finally`, and clear the current-turn reference in `finally` only when it still references this turn's controller. Verify: `node --test tests/unit/engine/abort.test.js` passes (controller passed to stream; cleared after turn).
- [ ] 1.2 Add `abort()` to the engine capability object: abort the current turn's controller and return `{ aborted: true }`, or `{ aborted: false }` when no turn is in flight; never throws; JSDoc on the public method. Verify: unit tests cover idle no-op, double abort, and abort racing turn completion (`tests/unit/engine/abort.test.js`).
- [ ] 1.3 Restore the turn baseline after an aborted turn's stream settles (reuse `restoreTurnBaseline` with the baseline captured at turn start), so the thread stays consistent for the next message. Verify: unit test asserts baseline restore is invoked after an aborted turn and not after a clean turn (`tests/unit/engine/abort.test.js`).

## 2. Transport abort routing (src/engine/transport.js)

- [ ] 2.1 Route the `abort` command to `engine.abort()` instead of `engine.resetThreadState()`, replying `{ type: "result", result: { aborted: <boolean> } }` from the engine's return value. Verify: transport test asserts the stub engine's `abort` was called (and `resetThreadState` was not) and the result frame carries the boolean (`tests/unit/engine/transport.test.js`).

## 3. Tests

- [ ] 3.1 Add `tests/unit/engine/abort.test.js` covering: abort ends an in-flight stream; abort with no in-flight turn is a no-op (`{ aborted: false }`); double abort; abort during a clarify interrupt leaves the paused state resumable; abort racing turn completion does not affect a subsequent turn. Mock the orchestrator module — no real API calls. Verify: `node --test tests/unit/engine/abort.test.js` passes.
- [ ] 3.2 Extend `tests/unit/engine/transport.test.js`: add `abort` to the stub engine and assert abort routing plus the boolean result frame for both the interrupted and idle cases. Verify: `node --test tests/unit/engine/transport.test.js` passes.

## 4. Verification

- [ ] 4.1 Run the scoped test files, `npm run lint`, and `npm run coverage`; confirm no forbidden patterns (no console.log, no silent catches) and JSDoc on all new public functions. Verify: lint clean, coverage report regenerated, scoped tests green.

## Workflow follow-up

- Archive this change via the openspec-archive-change step of the pipeline (not a tracked task).