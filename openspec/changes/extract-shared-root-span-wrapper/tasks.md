# Tasks

## 1. Implement shared root-span wrapper

- [ ] 1.1 Add `withRootSpan(name, attributes, fn)` helper in `index.js` that starts a span via `getSpanTracer()`, runs `fn` inside `context.with(trace.setSpan(...))`, sets `SpanStatusCode.OK` on success, records the exception and sets `SpanStatusCode.ERROR` on failure (rethrow), and ends the span in `finally`. Verify by running `npm run lint`.
- [ ] 1.2 Rewrite `runAgent` to use `withRootSpan("agent.turn", { "mz.turn.provider": providerName }, ...)` preserving the existing body and return shape. Verify by running `npm run test`.
- [ ] 1.3 Rewrite `runIndexCode` to use `withRootSpan("agent.index", {}, ...)` preserving the existing body and return shape, and remove the now-redundant local dynamic `await import("@opentelemetry/api")`. Verify by running `npm run test`.

## 2. Add test coverage

- [ ] 2.1 Add a unit test verifying a throwing `fn` produces a span with ERROR status and a recorded exception, following the existing `node --test` + `node:assert/strict` conventions in `tests/unit/telemetry.test.js`. Verify by running `npm run test`.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
