# Design

## Context

See proposal.md — Why. `index.js` currently duplicates the OpenTelemetry root-span lifecycle in `runAgent()` (span `agent.turn`) and `runIndexCode()` (span `agent.index`). Both use `getSpanTracer()` (index.js-local, line 134) and the module-level `context, trace, SpanKind, SpanStatusCode` imports (line 27). The project already has a similar wrapper pattern in `src/telemetry/llmInstrumenter.js` (`withLlmCallSpan`) and `src/telemetry/skillInstrumenter.js` (`withSkillExecutionSpan`).

## Goals / Non-Goals

**Goals:**
- Introduce a single `withRootSpan(name, attributes, fn)` helper in `index.js` that encapsulates the span lifecycle (start, context, status, exception, end).
- Rewrite `runAgent` and `runIndexCode` to use it, preserving exact span names, attributes, and status semantics.

**Non-Goals:**
- Moving the helper into `src/telemetry/` — it depends on index.js-local `getSpanTracer()` state; extracting that is a larger change.
- Changing span names, attributes, or tracing output.

## Decisions

**Decision: Keep the helper in `index.js`, not `src/telemetry/`.**
The helper depends on `getSpanTracer()`, which is index.js-local and falls back to a no-op tracer before the SDK starts. Extracting both the helper and `getSpanTracer` into `src/telemetry/` is a larger change than this issue warrants (per the issue's "Alternatives Considered"). Keeping it local preserves the existing no-op-tracer fallback behavior.

**Decision: Signature `withRootSpan(name, attributes, fn)` returning the result of `fn`.**
This mirrors the existing `withLlmCallSpan`/`withSkillExecutionSpan` pattern (which take an options object) but is simpler for the two call sites here, which only need a name, attributes, and a function. The helper returns the value of `fn` so callers keep their existing return shape.

**Decision: Use `SpanKind.INTERNAL` and `SpanStatusCode` from the module-level import.**
Both call sites already use `SpanKind.INTERNAL` and `SpanStatusCode.OK/ERROR`; the helper reuses the module-level imports. The local dynamic `await import("@opentelemetry/api")` inside `runIndexCode` becomes redundant and is removed.

**Decision: End the span in `finally`; record exception and set ERROR before rethrow.**
This preserves the exact current behavior: on success set OK, on error record the exception, set ERROR, and rethrow; always end the span.

## Risks / Trade-offs

- [No-op tracer path] → The helper calls `getSpanTracer()`, which already returns a no-op tracer when telemetry is disabled or the SDK hasn't started, so the helper stays inert and never throws on a null tracer.
- [Synchronous throw inside `fn`] → The `try/catch/finally` in the helper catches synchronous throws as well as async rejections, so `recordException`/`setStatus(ERROR)`/`end()` still run.
- [Behavioral drift] → The helper preserves exact span names, attributes, and status semantics; the unit test for the throwing path guards against regression.
