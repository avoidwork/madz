# Proposal: Wire OpenTelemetry instrumenters into harness boundaries

## Why

The `src/telemetry/` module ships four instrumenters (`instrumentLlmCall`, `instrumentSkillExecution`, `createTokenCounter`, `createDurationHistogram`) that are fully tested but have zero call sites in `src/` — the only references are in `tests/unit/telemetry.test.js`. `index.js` captures `tracer = getTracer()` and exports it; nothing consumes it. The only telemetry leaving the process is ambient auto-instrumentation. Because madz is an AI harness, the instrumentation belongs at the harness's own semantic boundaries, and the current setup has defects (after-the-fact backdated spans, no logs-signal handling, no resource attributes, no redaction on the auto-instrumented path, a 0.1 sampling default, late init, non-semconv names) that would make wiring them useless.

## What Changes

- Rewrite `src/telemetry/llmInstrumenter.js` and `src/telemetry/skillInstrumenter.js` to open create-and-hold spans inside `context.with()` with `SpanKind` passed to `startSpan`, returning a handle the caller ends when the operation completes (replaces the backdated `startSpan`/`end` pattern).
- Wrap `runAgent` in `index.js` with a turn-level root span opened via `context.with()` so LLM, skill, and auto-instrumented HTTP spans nest under it.
- Wire `instrumentLlmCall` at the LLM provider boundary (`src/provider/openai.js` `createChatModel`, plus the azure/bedrock factories); wire `instrumentSkillExecution` and `createDurationHistogram` at the skill execution boundary (`src/tools/skills/index.js` `skillImpl`); wire `createTokenCounter` where token usage is known.
- Fix `src/telemetry/provider.js`: pass `logRecordProcessors` to `NodeSDK` (prevents the unconfigured OTLP logs fallthrough to `http://localhost:4318/v1/logs`), pass `serviceName`, `resourceAttributes`, and `views`; wrap the OTLP exporters in a redacting SpanProcessor so auto-instrumented spans are PII-redacted per AGENTS.md §1.2.
- Change `src/telemetry/sampler.js` `DEFAULT_RATIO` from 0.1 to 1.0 (interactive CLI, not a high-throughput service).
- Hoist `metrics.getMeter()` out of the factories in `src/telemetry/metrics.js` so one meter is reused; rename metrics to the semconv names `gen_ai.client.token.usage` and `gen_ai.server.request.duration`; replace `llm.total_tokens`/`llm.latency_ms` customs with `gen_ai.*` attributes.
- Move telemetry init in `index.js` before cron sync/onboarding and ensure the `--index-code` path is traced.
- Rewrite the stale `docs/FLOWS.md` telemetry section (remove `ConsoleSpanExporter`, `traceExporter` option, and `sampling: { strategy: "probability" }` documentation; describe actual `provider.js` behavior).
- Update `tests/unit/telemetry.test.js` in lockstep with the new span shape, metric names, and sampling default.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `telemetry`: The existing telemetry spec's requirements are extended and amended — spans become real create-and-hold spans with parent linkage and SpanKind; a turn-level root span is added; metric names move to semconv (`gen_ai.client.token.usage`, `gen_ai.server.request.duration`); the sampling default rises to 1.0; redaction covers the auto-instrumented export path; the logs signal is made explicit; resource attributes are set; telemetry initializes before fallible subsystems.

## Impact

- **Code:** `src/telemetry/llmInstrumenter.js`, `src/telemetry/skillInstrumenter.js`, `src/telemetry/provider.js`, `src/telemetry/sampler.js`, `src/telemetry/metrics.js`, `src/provider/openai.js`, `src/provider/azure.js`, `src/provider/bedrock.js`, `src/tools/skills/index.js`, `index.js`.
- **Tests:** `tests/unit/telemetry.test.js` updated in lockstep; new tests for nesting, SpanKind, call-site wiring, and the 1.0 sampling default.
- **Docs:** `docs/FLOWS.md` telemetry section rewritten.
- **Dependencies:** none — `@opentelemetry/api`, `@opentelemetry/sdk-node`, and `@opentelemetry/semantic-conventions` are already installed.
- **Behavior:** with `exporter.protocol: console`, spans go to the pino log file and logs no longer POST over OTLP HTTP to an unconfigured endpoint; `service.name` is set instead of `unknown_service`; all agent traces are sampled by default.