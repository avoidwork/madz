# subagent-response-format Specification

## Purpose

Schema-validated, typed results from subagents: an optional `responseFormat` Zod schema on subagent
definitions constrains the subagent's final output, validated at the subagent boundary before it
reaches the orchestrator, with fail-closed structured errors on mismatch.

## Requirements

### Requirement: Optional responseFormat on subagent definitions

The system SHALL accept an optional `responseFormat` field on subagent definitions, holding a Zod
schema. Subagent definitions that do not declare `responseFormat` SHALL behave exactly as before,
returning free text to the orchestrator.

#### Scenario: Definition without responseFormat is unaffected

- **WHEN** a subagent definition is created without a `responseFormat`
- **THEN** the subagent's final output SHALL be returned to the orchestrator as free text, unchanged

#### Scenario: Definition with responseFormat is accepted

- **WHEN** a subagent definition is created with a `responseFormat` Zod schema
- **THEN** the definition SHALL be registered and the schema SHALL be retained for boundary validation

### Requirement: Boundary validation of subagent output

When a subagent definition declares `responseFormat`, the system SHALL validate the subagent's final
output against the schema before it reaches the orchestrator. On successful validation, the
orchestrator SHALL receive the parsed structured object, not a string.

#### Scenario: Conforming result reaches the orchestrator parsed

- **WHEN** a subagent with `responseFormat` produces output conforming to the schema
- **THEN** the orchestrator SHALL receive the parsed structured object

#### Scenario: Validation does not hang on pathological input

- **WHEN** a subagent with `responseFormat` produces output that is extremely large or malformed
- **THEN** validation SHALL complete with a result or a structured error, never hang

### Requirement: Fail-closed structured validation errors

When a subagent's final output does not conform to its `responseFormat` schema, the system SHALL
surface a structured error naming the failing field path, including nested paths. The system SHALL
NOT fall back to passing the raw text through to the orchestrator.

#### Scenario: Non-conforming result produces a structured error

- **WHEN** a subagent with `responseFormat` produces output that fails schema validation
- **THEN** the system SHALL surface a structured error naming the failing field
- **THEN** the raw text SHALL NOT be passed through to the orchestrator

#### Scenario: Nested schema failure identifies the path

- **WHEN** validation fails on a nested field of the schema
- **THEN** the structured error SHALL identify the full field path of the failure

#### Scenario: Valid JSON of the wrong shape is rejected

- **WHEN** a subagent returns valid JSON that does not match the schema's shape
- **THEN** the system SHALL surface a structured validation error

#### Scenario: Reject-everything schema errors without hanging

- **WHEN** a subagent's `responseFormat` schema rejects all possible output
- **THEN** the system SHALL surface a structured error, not hang or retry indefinitely
