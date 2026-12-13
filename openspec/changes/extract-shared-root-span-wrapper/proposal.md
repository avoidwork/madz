# Proposal

## Why

The OpenTelemetry root-span lifecycle is duplicated in `index.js`: `runAgent()`
opens an `agent.turn` span and `runIndexCode()` opens an `agent.index` span, each
repeating the identical start → `context.with(trace.setSpan(...))` → try/catch →
`recordException` / `setStatus(OK/ERROR)` → `finally { end() }` boilerplate. Two
copies of the same lifecycle drift when edited independently (e.g. forgetting
`recordException` in one copy). A single helper makes the pattern correct by
construction. Closes #2393.

## What Changes

- Add a module-local `withRootSpan(name, attributes, fn)` helper in `index.js`
  next to `getSpanTracer()` that owns the full root-span lifecycle.
- Rewrite `runAgent()` to wrap its turn work in `withRootSpan("agent.turn", ...)`,
  removing its inline try/catch/finally span boilerplate.
- Rewrite `runIndexCode()` to wrap its indexing work in
  `withRootSpan("agent.index", ...)`, removing its inline boilerplate and its
  now-redundant dynamic `@opentelemetry/api` import (already imported at module top).
- Export `withRootSpan` for testing alongside the existing test exports.
- Add a unit test covering the throwing-`fn` path (ERROR status + recorded
  exception) and the no-op tracer path.

No behavior change: span names, attributes, kinds, and status semantics are
identical before and after.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

(none — pure refactor; the `telemetry` capability's observable behavior is
unchanged, so no spec delta is required)

## Non-goals

- Moving the helper to `src/telemetry/` — it depends on index.js-local
  `getSpanTracer()` state; extracting that too is a larger change than this
  issue warrants (per the issue's Alternatives Considered).
- Changing span names, attributes, sampling, or exporter behavior.
- Refactoring `getSpanTracer()` itself.

## Impact

- `index.js` — new helper, two rewritten call sites, one export added, one dead
  dynamic import removed.
- `tests/unit/` — new unit test for `withRootSpan`.
- No dependency, config, or API changes.
