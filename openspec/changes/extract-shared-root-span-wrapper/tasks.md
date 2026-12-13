# Tasks

## 1. Implementation

- [ ] 1.1 Add `withRootSpan(name, attributes, fn)` helper in `index.js` next to
  `getSpanTracer()`, implementing the full root-span lifecycle (start via
  `getSpanTracer()`, run `fn` inside `context.with(trace.setSpan(...))`, set OK
  status and return fn's value on success, `recordException` + ERROR status +
  rethrow on failure, `end()` in `finally`).
- [ ] 1.2 Rewrite `runAgent()` to wrap its turn work in
  `withRootSpan("agent.turn", { "mz.turn.provider": providerName }, ...)`,
  removing the inline span boilerplate while preserving the stream/consume logic
  and return shape.
- [ ] 1.3 Rewrite `runIndexCode()` to wrap its indexing work in
  `withRootSpan("agent.index", {}, ...)`, removing the inline boilerplate and the
  now-dead dynamic `@opentelemetry/api` import.
- [ ] 1.4 Add `withRootSpan` to the test-export block at the bottom of `index.js`.

## 2. Testing

- [ ] 2.1 Add a unit test (e.g. `tests/unit/rootSpan.test.js`) verifying: a
  throwing `fn` produces a span with ERROR status and a recorded exception; the
  span ends exactly once; the success path returns fn's value with OK status; the
  no-op tracer path (telemetry disabled) is inert and does not throw.
- [ ] 2.2 Run `npm run test` and `npm run lint`; all pass.
