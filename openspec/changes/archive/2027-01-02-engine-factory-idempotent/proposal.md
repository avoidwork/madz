# Proposal

## Why

The `createEngine()` factory in `src/engine/index.js` is not idempotent. The engine-core spec (`openspec/specs/engine-core/spec.md`) requires that "the factory SHALL be idempotent: repeated initialization requests share one run," but each call to `createEngine()` builds a fresh engine with no memoization. Repeated initialization re-initializes all subsystems (config, memory, skills, session, checkpointer, orchestrator) and returns a distinct capability object, violating the spec's "Repeated initialization" scenario.

## What Changes

- Add a module-level memoized promise (`let enginePromise`) in `src/engine/index.js`.
- `createEngine()` returns the memoized promise when it is already resolved or in-flight, so repeated initialization shares one run and returns the same capability object.
- The first call assigns the promise and honors the existing `createOrchestrator` injection option used by tests.
- Add a test for the "Repeated initialization" scenario in `tests/unit/engine/`.

## Capabilities

### New Capabilities

None. This is a pure implementation fix that makes the code conform to the existing `engine-core` spec; no spec-level behavior changes.

### Modified Capabilities

None. The `engine-core` spec already requires factory idempotency; no requirement text changes.

## Non-goals

- No changes to turn dispatch, abort, resume, provider switching, or shutdown behavior.
- No changes to the `engine-core` spec text.
- No changes to the engine transport or interface contract.

## Impact

- `src/engine/index.js` — the factory is modified to memoize its run.
- `tests/unit/engine/` — a new test for the "Repeated initialization" scenario.
