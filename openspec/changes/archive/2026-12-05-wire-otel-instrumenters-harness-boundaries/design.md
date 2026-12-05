# Design

## Context

See proposal.md — Why. The `src/telemetry/` module is fully tested but unreachable from `src/`; `index.js` captures `tracer = getTracer()` and exports it with no consumer. The installed OpenTelemetry stack (`@opentelemetry/api`, `@opentelemetry/sdk-node`, `@opentelemetry/semantic-conventions`) already provides every API this change needs. Auto-instrumentation cannot deliver LLM spans: `@opentelemetry/instrumentation-openai` 0.23.0 supports `openai >=4.19.0 <7` but the installed `openai` is 7.53.0, and the LangChain stack has no `@opentelemetry/*` imports (LangSmith-only tracing).

## Goals / Non-Goals

**Goals:**
- Real, nestable spans at the harness's semantic boundaries (turn root, LLM call, skill execution).
- A privacy-correct provider setup: explicit logs signal, resource attributes, redaction on every exported span, 1.0 sampling default.
- Semconv-aligned attribute and metric names.
- Telemetry initialized before fallible subsystems, including the `--index-code` path.

**Non-Goals:**
- LangSmith/LangChain-native tracing integration.
- New npm packages or new config keys.
- Changing the exporter protocol surface (console / OTLP HTTP / OTLP gRPC stay as-is).

## Decisions

1. **Create-and-hold spans over backdated spans.** `llmInstrumenter.js` and `skillInstrumenter.js` open spans inside `context.with()` and return a handle the caller ends when the operation completes. Alternative considered: keep the after-the-fact `startSpan(name, { startTime })` pattern — rejected because there is no parent linkage, no `SpanKind`, and spans cannot nest.

2. **Turn root span in `runAgent`.** `index.js` wraps `runAgent` in a span opened via `context.with()` so LLM, skill, and auto-instrumented HTTP spans nest under it. Alternative: instrument only the provider boundary — rejected because without a turn root the spans are orphans.

3. **Call-site wiring.** `instrumentLlmCall` attaches at the LLM provider boundary (`src/provider/openai.js` `createChatModel`, plus the azure/bedrock factories); `instrumentSkillExecution` and `createDurationHistogram` attach at `src/tools/skills/index.js` `skillImpl`; `createTokenCounter` records where token usage is known. The no-op tracer keeps behavior unchanged when telemetry is disabled.

4. **Explicit logs signal.** `provider.js` passes `logRecordProcessors` to `NodeSDK` so the SDK does not fall through to `configureLoggerProviderFromEnv` (which defaults `OTEL_LOGS_EXPORTER` to `otlp` and POSTs to `http://localhost:4318/v1/logs`). Remote log export must be explicit user configuration.

5. **Redacting SpanProcessor wrapping the OTLP exporters.** `redactAttributes` currently runs only in the harness instrumenters and `logSpanExporter`; auto-instrumented HTTP/undici spans export URLs and headers untouched. A redacting SpanProcessor wrapping the OTLP exporters covers the path that actually exports remotely, per AGENTS.md §1.2.

6. **Sampling default 1.0.** `sampler.js` `DEFAULT_RATIO` changes from 0.1 to 1.0. Ratio sampling discards 90% of agent traces in an interactive CLI.

7. **Single hoisted meter.** `metrics.getMeter()` is hoisted out of the factories in `metrics.js` so one meter is reused; metric names become `gen_ai.client.token.usage` and `gen_ai.server.request.duration`.

8. **Init order.** Telemetry init moves before cron sync/onboarding in `index.js`, and the `--index-code` path initializes telemetry before indexing so indexing runs are traced. Telemetry init failure degrades gracefully (bootstrap continues).

## Risks / Trade-offs

- [Existing tests assert the old span shape, metric names, and 0.1 default] → Update `tests/unit/telemetry.test.js` in lockstep with the implementation.
- [Wrapping `runAgent` could alter the returned result or abort behavior] → The span wraps the call without changing the returned value; errors are recorded on the span and re-thrown unchanged.
- [Redacting SpanProcessor could strip legitimate attributes] → Redaction reuses the existing `redactAttributes` PII rules only; no allowlist behavior changes.
- [Telemetry init earlier could slow bootstrap] → Init is already async and idempotent; failure is caught and bootstrap continues.