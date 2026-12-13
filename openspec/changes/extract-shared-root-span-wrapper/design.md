# Design

## Context

`index.js` opens two root spans for harness work: `agent.turn` in `runAgent()`
and `agent.index` in `runIndexCode()`. Both repeat the same lifecycle:

1. `getSpanTracer().startSpan(name, { kind: SpanKind.INTERNAL, attributes })`
2. `context.with(trace.setSpan(context.active(), span), async () => { ... })`
3. `try { result; span.setStatus(OK); return result } catch (err) {
   span.recordException(err); span.setStatus(ERROR); throw err } finally {
   span.end() }`

`getSpanTracer()` falls back to a no-op tracer when the SDK has not started or
telemetry is disabled, so the wrapper must stay inert in that path.

## Decisions

### 1. Helper shape

```js
async function withRootSpan(name, attributes, fn) {
  const span = getSpanTracer().startSpan(name, {
    kind: SpanKind.INTERNAL,
    attributes,
  });
  return context.with(trace.setSpan(context.active(), span), async () => {
    try {
      const result = await fn();
      span.setStatus({ code: SpanStatusCode.OK });
      return result;
    } catch (err) {
      span.recordException(err);
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw err;
    } finally {
      span.end();
    }
  });
}
```

- `attributes` defaults to `{}` at call sites that pass none (`runIndexCode`).
- `fn` is invoked inside the `try`, so a synchronous throw inside an async `fn`
  is still recorded and the span still ends.
- Return value passes through untouched (`runAgent` returns an object;
  `runIndexCode` returns an exit code).

### 2. Location: index.js, not src/telemetry/

The helper depends on the index.js-local `getSpanTracer()` module state
(`tracer` / `noopTracer` populated by `bootstrap()`). Moving it to
`src/telemetry/` would require extracting that state too — a larger change
than the issue warrants (issue #2393, Alternatives Considered).

### 3. Export for testing

`withRootSpan` is added to the existing `export { ... }` test-export block at
the bottom of index.js, matching how `parseArgs` and friends are exported for
`tests/unit/`.

### 4. Dead import removal

`runIndexCode()` currently does a dynamic
`import("@opentelemetry/api")` for `context, trace, SpanKind, SpanStatusCode`.
After the rewrite the helper uses the module-top static import (line 27), so
the dynamic import becomes dead code and is removed.

## Risks

- **Behavior parity**: span names, kinds, attributes, and status semantics are
  unchanged; the refactor is mechanical. Existing tests plus a new unit test
  for the throw path guard this.
- **No-op tracer path**: `startSpan` on the no-op tracer returns an inert span;
  `setStatus`/`recordException`/`end` are safe no-ops. Covered by a test.
