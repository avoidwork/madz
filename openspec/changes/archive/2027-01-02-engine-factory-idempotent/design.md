# Design

## Context

See proposal.md - Why. The `createEngine()` factory in `src/engine/index.js` currently builds a fresh engine on every call, re-initializing all subsystems and returning a distinct capability object. The engine-core spec requires the factory to be idempotent: repeated initialization requests share one run.

## Goals / Non-Goals

**Goals:**
- Make `createEngine()` idempotent so repeated calls share one run and return the same capability object.
- Preserve the existing `createOrchestrator` injection option used by tests.
- Add a test for the "Repeated initialization" scenario.

**Non-Goals:**
- No changes to turn dispatch, abort, resume, provider switching, or shutdown.
- No changes to the engine-core spec text.

## Decisions

**Decision: Module-level memoized promise.**

Introduce a module-scoped `let enginePromise = null;` in `src/engine/index.js`. `createEngine()` checks it: if already set, return it; otherwise assign the in-flight promise and return it. This makes repeated calls (whether the first run is in-flight or resolved) share the same run and capability object.

- **Alternative considered:** A per-call cache keyed by options. Rejected — the spec requires a single shared run regardless of options, and a module-level singleton is the simplest correct implementation. The `createOrchestrator` option is only honored on the first call, which is the intended behavior for a shared singleton.
- **Alternative considered:** Wrapping the body in a memoized helper. Rejected — the module-level promise is minimal and keeps the existing body intact.

The memoized promise is module-level, not per-call, so repeated calls share it. The first call assigns the promise and honors the injected `createOrchestrator`; subsequent calls return the same promise without re-running the body.

## Risks / Trade-offs

- [The memoized promise is never reset] → This is intentional: the engine is a process-wide singleton. A reset would break the shared-run contract. No reset is added.
- [Tests that boot multiple engines in one process] → The existing `abort.test.js` boots engines via `createEngine`; with memoization, subsequent boots in the same process would share the first engine. The new test must account for this, and existing tests that rely on distinct engines may need to be reviewed. The memoization is the correct behavior per spec; tests that need a fresh engine must run in a separate module/process or reset the module state.
