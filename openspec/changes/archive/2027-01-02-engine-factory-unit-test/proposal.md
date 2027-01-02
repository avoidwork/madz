# Proposal

## Why

The engine factory (`createEngine()` in `src/engine/index.js`) is the core of the headless engine concept, but there is no dedicated unit test verifying that it boots headless and exposes the full capability and introspection surface. The `headless-engine-interface-contract` change referenced `tests/unit/engine/index.test.js`, which does not exist. Without a dedicated test, headless boot and the introspection bindings are not directly verified.

## What Changes

- Add a dedicated unit test under `tests/unit/engine/` that:
  - Boots the engine headless via `createEngine()` and asserts it resolves without error when invoked without a frontend.
  - Asserts the full turn-lifecycle capability surface exists: dispatch, resume, abort, switchProvider, compactContext, getContextMessages, resetThreadState, listSessions, saveCurrentSession, shutdown.
  - Asserts the introspection bindings exist: config, registry, sessionState, checkpointer, model, systemPrompt, contextLength, getProviderName, getProviderConfig.
- The idempotency scenario (repeated initialization shares one run) is already covered by `tests/unit/engine/factory.test.js` (PR #3012, merged into main) and is not duplicated here.

## Capabilities

### New Capabilities

None. This is a test-only change; no spec-level behavior changes.

### Modified Capabilities

None. The `engine-core` spec already describes the engine factory behavior; this change only adds test coverage for it.

## Impact

- `tests/unit/engine/index.test.js` (new) — or an extension of `tests/unit/engine/factory.test.js`. Either is acceptable; the test must cover headless boot and the introspection bindings not yet asserted.
- No production code changes. No dependency changes.

## Non-goals

- Not duplicating the idempotency scenario already covered by `tests/unit/engine/factory.test.js`.
- Not changing the engine factory's behavior or the `engine-core` spec.
- Not adding integration/transport tests.
