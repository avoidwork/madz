# Design

## Context

See proposal.md - Why. `index.js` currently duplicates the root-span wrapper in `runAgent()` and `runIndexCode()`. Both call `getSpanTracer().startSpan(...)`, wrap work in `context.with(trace.setSpan(context.active(), span), ...)`, and repeat the same try/catch/finally with `recordException`, `setStatus(OK/ERROR)`, and `end()`. The `context`, `trace`, `SpanKind`, and `SpanStatusCode` imports from `@opentelemetry/api` are already present at the top of `index.js`.

## Goals / Non-Goals

**Goals:**
- Extract a single `withRootSpan(name, attributes, fn)` helper that encapsulates the full root-span lifecycle.
- Rewrite `runAgent` and `runIndexCode` to use it, preserving exact span names, attributes, status codes, exception recording, and end behavior.
- Keep the no-op tracer path working: when telemetry is disabled or the SDK has not started, `getSpanTracer()` returns the no-op tracer and the wrapper must stay inert (not throw on a null tracer).

**Non-Goals:**
- No change to span names, attributes, or semantics.
- No change to the telemetry SDK setup, `getSpanTracer`, or `src/telemetry/*` modules.
- No change to other call sites or to the `--index-code` tracing path.

## Decisions

**Decision: `withRootSpan(name, attributes, fn)` as a single helper.**
The helper resolves the tracer via the existing `getSpanTracer()`, starts a span with `kind: SpanKind.INTERNAL` and the supplied attributes, runs `fn` inside `context.with(trace.setSpan(context.active(), span), fn)`, sets `SpanStatusCode.OK` on success, records the exception and sets `SpanStatusCode.ERROR` on throw (re-throwing), and always calls `span.end()` in a `finally` block.

- *Alternative considered:* Keep the two call sites separate and only deduplicate the try/catch/finally. Rejected — the duplication is the whole problem; a single helper removes it entirely and gives one place to reason about span lifecycle.
- *Alternative considered:* Move the helper into `src/telemetry/`. Rejected — the issue scopes the change to `index.js`, and the helper is tightly coupled to `getSpanTracer()` and the module-local `context`/`trace` imports already present there.

**Decision: `attributes` is optional.**
`runIndexCode` passes `undefined` for attributes (it currently starts a span with only `kind`). The helper passes `attributes` through to `startSpan` only when provided, preserving the existing behavior where `agent.index` has no attributes.

**Decision: optional `tracer` parameter for testability.**
The helper accepts an optional `tracer` argument (defaulting to `getSpanTracer()`), following the existing pattern in `src/telemetry/llmInstrumenter.js` and `skillInstrumenter.js` where span helpers accept a tracer for tests. Production call sites pass no tracer, so behavior is unchanged.

**Decision: `skip_specs: true`.**
This is a pure refactor with no spec-level behavior change. The existing `telemetry` capability already specifies the span contract (create-and-hold spans, status, nesting); this change only removes internal duplication without altering that contract. No new or modified capability is warranted.

## Risks / Trade-offs

- [Behavioral drift] → The helper must preserve exact span names (`agent.turn`, `agent.index`), attributes (`mz.turn.provider`), status codes, and end ordering. Mitigated by unit tests asserting the success and error paths against a mock tracer.
- [No-op tracer path] → When telemetry is disabled, `getSpanTracer()` returns the no-op tracer; the wrapper must not throw. Mitigated by a test exercising the wrapper with the no-op tracer.
- [Synchronous throw inside `fn`] → Must be caught, recorded, and rethrown. Mitigated by a test that throws synchronously inside `fn`.

## Migration Plan

Single-file refactor in `index.js` plus new unit tests. No deployment or rollback concerns beyond reverting the commit.

## Open Questions

None.
