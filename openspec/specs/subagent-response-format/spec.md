# subagent-response-format Specification

## Purpose

Validates subagent final output against a configurable Zod schema, producing structured errors on failure and passing through validated results on success.

## Requirements

### Requirement: Optional responseFormat field on subagent definitions

The system SHALL support an optional `responseFormat` field on subagent definitions. When absent, the subagent behaves exactly as before with no validation applied. When present, the field SHALL contain a Zod schema definition that constrains the subagent's final output.

#### Scenario: Subagent without responseFormat
- **WHEN** a subagent definition has no `responseFormat` field
- **THEN** the subagent's final output passes through to the orchestrator unchanged with no validation

#### Scenario: Subagent with responseFormat
- **WHEN** a subagent definition includes a `responseFormat` field with a valid Zod schema
- **THEN** the subagent's final output is validated against that schema before reaching the orchestrator

### Requirement: Validation occurs on final output only

The system SHALL validate only the subagent's final output against the `responseFormat` schema. Intermediate tool call outputs and streaming tokens SHALL NOT be validated.

#### Scenario: Intermediate tool calls are not validated
- **WHEN** a subagent with `responseFormat` makes intermediate tool calls
- **THEN** those tool call outputs pass through without schema validation

#### Scenario: Final output is validated
- **WHEN** a subagent with `responseFormat` produces its final response
- **THEN** that response is validated against the configured Zod schema

### Requirement: Fail-closed validation

The system SHALL fail closed: a non-conforming result MUST produce a structured error and MUST NEVER be passed through as raw text. There SHALL be no code path where invalid output silently becomes the result.

#### Scenario: Output conforms to schema
- **WHEN** a subagent's final output passes Zod schema validation
- **THEN** the parsed and validated result is returned to the orchestrator

#### Scenario: Output does not conform to schema
- **WHEN** a subagent's final output fails Zod schema validation
- **THEN** a structured error is returned to the orchestrator and the raw output is NOT passed through

### Requirement: Structured error on validation failure

The system SHALL return a structured error object on validation failure that includes the field path that failed, the expected type, the received value (truncated if large), and the Zod error code.

#### Scenario: Single field failure
- **WHEN** validation fails on a top-level field
- **THEN** the error object contains the field name, expected type, received value, and Zod error code

#### Scenario: Nested field failure
- **WHEN** validation fails on a nested field (e.g., `results[0].score`)
- **THEN** the error object contains the full dot-path to the failing field

### Requirement: Bounded schema input

The system SHALL enforce bounded input on the `responseFormat` schema to prevent unbounded input. String lengths, array sizes, and nesting depth SHALL be limited by the config schema validation.

#### Scenario: Schema with unbounded string
- **WHEN** a `responseFormat` schema definition contains an unbounded string field
- **THEN** the config validation rejects it or the runtime enforces a maximum length

### Requirement: No MADZ_ prefix on environment variables

The system SHALL NOT introduce any environment variables with the `MADZ_` prefix for the `responseFormat` feature. Configuration is modeled entirely in `config.yaml`.

#### Scenario: Feature configuration
- **WHEN** the `responseFormat` feature is configured
- **THEN** no `MADZ_`-prefixed environment variables are read or required
