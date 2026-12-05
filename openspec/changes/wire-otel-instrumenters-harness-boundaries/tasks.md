# Tasks

## 1. Real spans in the instrumenters

- [x] 1.1 Rewrite `src/telemetry/llmInstrumenter.js` to open a create-and-hold span inside `context.with()` with `SpanKind.CLIENT` passed to `startSpan`, returning a handle the caller ends; replace `llm.total_tokens`/`llm.latency_ms` customs with `gen_ai.*` attributes; verify with updated unit tests in `tests/unit/telemetry.test.js`
- [x] 1.2 Rewrite `src/telemetry/skillInstrumenter.js` to open a create-and-hold span inside `context.with()` with `SpanKind.INTERNAL` passed to `startSpan` (not returned as a plain field), returning a handle the caller ends; verify with updated unit tests asserting nesting and status

## 2. Metrics and sampling

- [x] 2.1 Hoist `metrics.getMeter()` out of the factories in `src/telemetry/metrics.js` so one meter is reused; rename metrics to `gen_ai.client.token.usage` and `gen_ai.server.request.duration`; verify with updated unit tests
- [x] 2.2 Change `DEFAULT_RATIO` in `src/telemetry/sampler.js` from 0.1 to 1.0; verify with updated unit tests asserting the 1.0 default

## 3. Provider setup

- [x] 3.1 In `src/telemetry/provider.js` pass `logRecordProcessors`, `serviceName`, and `resourceAttributes` to the `NodeSDK` constructor; verify with unit tests that init succeeds and no OTLP logs fallthrough occurs
- [x] 3.2 Add a redacting SpanProcessor wrapping the OTLP exporters so auto-instrumented spans are PII-redacted before export; verify with unit tests that redaction is applied on the export path

## 4. Call-site wiring

- [x] 4.1 Wrap `runAgent` in `index.js` with a turn-level root span opened via `context.with()` so LLM and skill spans nest under it; verify with unit tests that the root span is created and ended
- [x] 4.2 Attach `instrumentLlmCall` at the LLM provider boundary (`src/provider/openai.js` `createInstrumentedChatModel`, which delegates to the azure/bedrock factories); verify with unit tests that spans are produced at the boundary
- [x] 4.3 Attach `instrumentSkillExecution` and `createDurationHistogram` at `src/tools/skills/index.js` `skillImpl`, and `createTokenCounter` where token usage is known; verify with unit tests that skill spans and metrics are recorded

## 5. Init order

- [x] 5.1 Move telemetry init in `index.js` before cron sync/onboarding and ensure the `--index-code` path initializes telemetry before indexing; verify with unit tests that init precedes the fallible subsystems

## 6. Docs and verification

- [x] 6.1 Rewrite the stale `docs/FLOWS.md` telemetry section (remove `ConsoleSpanExporter`, `traceExporter` option, and `sampling: { strategy: "probability" }`; describe actual `provider.js` behavior); verify the documented flow matches the implementation
- [x] 6.2 Run `npm run test`, `npm run lint`, and `npm run coverage`; verify all pass with no regressions

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.