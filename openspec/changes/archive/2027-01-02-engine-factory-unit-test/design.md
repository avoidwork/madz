# Design

## Context

See proposal.md - Why. The engine factory (`createEngine()` in `src/engine/index.js`) returns a capability object (lines ~579-614) exposing turn-lifecycle methods and introspection bindings. The `headless-engine-interface-contract` change referenced `tests/unit/engine/index.test.js`, which does not exist. The existing `tests/unit/engine/factory.test.js` (PR #3012) already covers idempotency and the turn-lifecycle surface, but not headless boot or the introspection bindings.

## Goals / Non-Goals

**Goals:**
- Add a unit test that boots the engine headless via `createEngine()` and asserts it resolves without error when invoked without a frontend.
- Assert the full capability surface (dispatch, resume, abort, switchProvider, compactContext, getContextMessages, resetThreadState, listSessions, saveCurrentSession, shutdown).
- Assert the introspection bindings (config, registry, sessionState, checkpointer, model, systemPrompt, contextLength, getProviderName, getProviderConfig).

**Non-Goals:**
- Not duplicating the idempotency scenario already covered by `factory.test.js`.
- Not changing production code or the `engine-core` spec.

## Decisions

- **Test file location**: Create `tests/unit/engine/index.test.js` (matching the original issue's referenced path) rather than extending `factory.test.js`. This keeps the headless-boot + introspection assertions in a dedicated file and avoids conflating them with the idempotency tests already in `factory.test.js`. Either is acceptable per the issue; the dedicated file is cleaner.
- **Orchestrator injection**: Mock the orchestrator via the `createOrchestrator` option (no module mocking), matching the existing `factory.test.js` and `abort.test.js` patterns. This avoids mocking the deepagents module.
- **Fresh engine per test**: Pass `reset: true` to `createEngine()` so each test boots a fresh engine (the factory is a process-wide memoized singleton).
- **Temp dir**: Use `mkdtemp` under `tmpdir()` for the engine's cwd/appPath, cleaned up in `after`.

## Risks / Trade-offs

- [Engine factory is memoized] → Pass `reset: true` to get a fresh engine per test.
- [Test must not require a real frontend or network] → Use the `createOrchestrator` injection and a fake agent; no network calls.
- [Duplicating idempotency assertions] → Keep the new file focused on headless boot + introspection; idempotency stays in `factory.test.js`.
