# Proposal

## Why

The OpenTelemetry root-span wrapper pattern is duplicated in `index.js`: `runAgent()` and `runIndexCode()` both start a span via `getSpanTracer()`, wrap the work in `context.with(trace.setSpan(...))`, and repeat the same try/catch/finally with `recordException`, `setStatus(OK/ERROR)`, and `end()`. This duplication invites drift between the two call sites and makes the span lifecycle harder to reason about.

## What Changes

- Add a `withRootSpan(name, attributes, fn)` helper in `index.js` that starts a span via `getSpanTracer()`, runs `fn` inside the ambient context, records exceptions, sets status, and ends the span in `finally`.
- Rewrite `runAgent` to use `withRootSpan("agent.turn", { "mz.turn.provider": providerName }, ...)`.
- Rewrite `runIndexCode` to use `withRootSpan("agent.index", undefined, ...)`.
- Add unit tests covering the success path, a throwing `fn` (ERROR status + recorded exception), and the no-op tracer path.

This is a pure refactor: span names, attributes, status codes, exception recording, and end behavior are preserved exactly. No spec-level behavior changes.

## Capabilities

### New Capabilities

None. This is a pure refactor with no spec-level behavior change.

### Modified Capabilities

None. The existing `telemetry` capability already specifies the span behavior (create-and-hold spans, status, nesting); this change only removes internal duplication without altering that contract.

## Non-goals

- No change to span names, attributes, or semantics.
- No change to the telemetry SDK setup, `getSpanTracer`, or `src/telemetry/*` modules.
- No change to other call sites or to the `--index-code` tracing path.

## Impact

- `index.js` — the only source file modified.
- `tests/unit/telemetry.test.js` (or a dedicated test file) — new tests for the wrapper.
- No new dependencies; `context`, `trace`, `SpanKind`, `SpanStatusCode` are already imported.
