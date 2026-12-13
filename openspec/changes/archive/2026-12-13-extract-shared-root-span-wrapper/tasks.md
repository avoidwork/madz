# Tasks

## 1. Implement shared root-span wrapper

- [x] 1.1 Add `withRootSpan(name, attributes, fn)` helper in `index.js` that starts a span via `getSpanTracer()`, runs `fn` inside `context.with(trace.setSpan(context.active(), span), fn)`, sets OK status on success, records exception + ERROR status and rethrows on failure, and ends the span in `finally`. Verify the helper is defined and exported/usable within the module.
- [x] 1.2 Rewrite `runAgent` to use `withRootSpan("agent.turn", { "mz.turn.provider": providerName }, async () => { ... })`, preserving the existing `agent.stream`/`consumeStream` logic and return shape. Verify the span name and attributes are unchanged.
- [x] 1.3 Rewrite `runIndexCode` to use `withRootSpan("agent.index", undefined, async () => { ... })`, preserving the `indexProjects` call and return. Verify the span name is unchanged and no attributes are added.

## 2. Tests

- [x] 2.1 Add unit tests for `withRootSpan` covering the success path (OK status + `end()` called) using a mock tracer. Verify the test passes.
- [x] 2.2 Add a unit test that a throwing `fn` produces a span with ERROR status and a recorded exception, and rethrows. Verify the test passes.
- [x] 2.3 Add a unit test covering the no-op tracer path (telemetry disabled) to confirm the wrapper stays inert and does not throw. Verify the test passes.

## 3. Verification

- [x] 3.1 Run the full test suite and confirm all tests pass.
- [x] 3.2 Run lint and confirm no new lint errors.
