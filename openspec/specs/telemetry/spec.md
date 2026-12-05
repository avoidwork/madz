## Purpose

OpenTelemetry tracing, metrics, sampling, and redaction for the madz harness. This capability defines the spans, metrics, and privacy guarantees the harness produces at its own semantic boundaries — agent turns, LLM provider calls, and skill executions.

## Requirements

### Requirement: Distributed Tracing
The system SHALL create and export OpenTelemetry spans for every LLM inference call, skill execution, and sandbox operation, capturing start time, end time, parent-child relationships, and status. Spans MUST be real create-and-hold spans opened inside the ambient OpenTelemetry context with a `SpanKind` passed to `startSpan`, so they nest correctly under their parent.

#### Scenario: LLM call creates a trace span
- **WHEN** the harness invokes an LLM provider
- **THEN** the system creates a span with attributes for provider name, model, input token count, and output token count

#### Scenario: Skill execution creates a trace span
- **WHEN** the harness executes a skill
- **THEN** the system creates a child span of the current invocation span with attributes for skill name, duration, and exit status

#### Scenario: Agent turn creates a root span
- **WHEN** the harness runs an agent turn
- **THEN** the system opens a turn-level root span inside the ambient context, and LLM spans, skill spans, and auto-instrumented HTTP spans nest under it instead of being orphans

#### Scenario: Spans carry a SpanKind and parent linkage
- **WHEN** an instrumented span is created
- **THEN** the `SpanKind` is passed to `startSpan` (not returned as a plain field) and the span links to its parent through the ambient context

### Requirement: Metrics Collection
The system SHALL export OpenTelemetry metrics for token usage, latency percentiles, tool execution costs, error rates, and memory persistence states, using semantic-convention metric names. A single meter instance MUST be reused across all instrumented call sites.

#### Scenario: Token usage metric is emitted
- **WHEN** an LLM inference completes
- **THEN** the system increments the `gen_ai.client.token.usage` counter for input and output dimensions

#### Scenario: Latency histogram records skill duration
- **WHEN** a skill execution finishes
- **THEN** the system records the execution duration in the `gen_ai.server.request.duration` histogram

#### Scenario: One meter is reused
- **WHEN** multiple instrumented call sites create counters or histograms
- **THEN** all instruments are created from a single shared meter instance

### Requirement: Sampling Configuration
The system SHALL support configurable trace sampling rates defined in `config.yaml` under `telemetry.sampling.ratio` (0.0 to 1.0). The default ratio MUST be 1.0, because the harness is an interactive CLI and ratio sampling would discard agent traces.

#### Scenario: 1% sampling rate is applied
- **WHEN** `telemetry.sampling.ratio` is set to `0.01`
- **THEN** the sampler retains only 1% of spans deterministically

#### Scenario: 100% sampling rate is applied
- **WHEN** `telemetry.sampling.ratio` is set to `1.0`
- **THEN** all spans are retained

#### Scenario: Default sampling retains all traces
- **WHEN** no `telemetry.sampling.ratio` is configured
- **THEN** the sampler defaults to a ratio of 1.0 and retains all spans

### Requirement: Exporter Configuration
The system SHALL support multiple OTEL exporters (console, OTLP HTTP, OTLP gRPC) with configurable endpoints and batch sizes defined in `config.yaml`. The logs signal MUST be explicit: the SDK MUST NOT fall through to environment-configured log export that POSTs to an unconfigured endpoint.

#### Scenario: OTLP HTTP exporter is configured
- **WHEN** `config.yaml` sets `telemetry.exporter.protocol: http` and `telemetry.exporter.endpoint: http://collector:4318`
- **THEN** the system initializes an HTTP-based OTLP trace exporter targeting the specified endpoint

#### Scenario: Export queue flushes on shutdown
- **WHEN** the harness receives a SIGTERM signal
- **THEN** the system flushes any pending spans in the exporter queue before exiting

#### Scenario: Logs are not exported to an unconfigured endpoint
- **WHEN** telemetry is initialized with `exporter.protocol: console`
- **THEN** the system passes explicit log record processors to the SDK so no OTLP HTTP logs are POSTed to a default endpoint the user never configured

### Requirement: Data Redaction
The system SHALL redact sensitive field values (API keys, tokens, secrets) from all span attributes and metric labels before they reach an exporter. Redaction MUST cover the auto-instrumented export path, not only harness-created spans.

#### Scenario: API key is redacted from LLM span
- **WHEN** an LLM invocation span includes an attribute containing an API key
- **THEN** the key value is replaced with `[REDACTED]` before the span is exported

#### Scenario: Redaction is configured via allowlist
- **WHEN** `telemetry.redact.paths` lists specific dotted paths to redact
- **THEN** attributes matching those paths are masked at instrumentation time

#### Scenario: Auto-instrumented spans are redacted
- **WHEN** auto-instrumented HTTP or undici spans capture URLs and headers
- **THEN** a redacting span processor strips PII from those spans before they reach any exporter

### Requirement: Resource Attributes
The system SHALL set resource attributes on the telemetry SDK, including a `service.name`, so backends do not bucket the data as `unknown_service`.

#### Scenario: Service name is set
- **WHEN** telemetry is initialized
- **THEN** the SDK is constructed with a `serviceName` and `resourceAttributes` so exported data carries a real `service.name`

### Requirement: Early Telemetry Initialization
The system SHALL initialize telemetry before the subsystems that can fail during bootstrap, and the `--index-code` path MUST be traced.

#### Scenario: Bootstrap failures are traced
- **WHEN** the harness bootstraps
- **THEN** telemetry is initialized before cron sync and onboarding, so failures in those subsystems are traced

#### Scenario: Indexing runs are traced
- **WHEN** the harness runs with `--index-code`
- **THEN** telemetry is initialized before indexing begins, so indexing runs produce spans