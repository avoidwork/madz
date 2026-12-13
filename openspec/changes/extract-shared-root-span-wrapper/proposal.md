# Proposal

## Why

The OpenTelemetry root-span wrapper pattern is duplicated in `index.js`: `runAgent()` and `runIndexCode()` both start a span via `getSpanTracer()`, wrap the work in `context.with(trace.setSpan(...))`, and repeat the same try/catch/finally with `recordException`, `setStatus(OK/ERROR)`, and `end()`. The identical boilerplate is easy to get subtly wrong when editing one copy without the other (e.g. forgetting `recordException` or ending the span outside the `finally`). A single helper makes the pattern correct by construction.

## What Changes

- Add a module-level helper `withRootSpan(name, attributes, fn)` in `index.js` that starts a span via `getSpanTracer()`, runs `fn` inside the ambient context, records exceptions, sets status, and ends the span in `finally`.
- Rewrite `runAgent` to use `withRootSpan("agent.turn", { "mz.turn.provider": providerName }, ...)`, preserving the existing body and return shape.
- Rewrite `runIndexCode` to use `withRootSpan("agent.index", {}, ...)`, preserving the existing body and return shape.
- Remove the now-redundant local dynamic `await import("@opentelemetry/api")` inside `runIndexCode` (the symbols are already imported at module level).
- Add a unit test verifying a throwing `fn` produces a span with ERROR status and a recorded exception.

No **BREAKING** changes. Span names, attributes, and status semantics are preserved exactly.

## Capabilities

### New Capabilities

None. This is a pure refactor with no spec-level behavior change — span names, attributes, and status semantics are preserved exactly, so no requirement changes. The existing `telemetry` capability already covers the span behavior.

### Modified Capabilities

None. No spec-level behavior changes.

## Impact

- `index.js` — the only source file modified (adds `withRootSpan`, rewrites `runAgent` and `runIndexCode`).
- `@opentelemetry/api` — already imported at module level (line 27); no new dependency.
- `getSpanTracer()` — existing index.js-local function (line 134), unchanged.
- Tests: add a unit test for the throwing-`fn` path in the existing `node --test` suite.

## Non-goals

- Moving the helper into `src/telemetry/` (it depends on index.js-local `getSpanTracer()` state; extracting that too is a larger change than this issue warrants).
- Changing the existing attribute set or span names.
- Any change to tracing output or behavior.
