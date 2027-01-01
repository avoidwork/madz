# run-context-schema Specification

## Purpose

Typed, validated per-run runtime context contract between the harness and the agent. Defines the allowed fields, enforces types via Zod, rejects unknown fields as a security boundary, and fails closed on validation errors.

## Requirements

### Requirement: Schema declares allowed context fields

The `RunContextSchema` Zod object declares exactly these fields:
- `sessionId` (optional string)
- `model` (optional string)
- `cwd` (required string)
- `userId` (optional string)
- `featureFlags` (optional record of booleans)

#### Scenario: Conforming context passes validation
- **WHEN** a context object with `cwd` set to a string and optional fields present or absent is validated
- **THEN** validation succeeds and returns the parsed object

#### Scenario: Missing required field fails validation
- **WHEN** a context object is missing the `cwd` field
- **THEN** validation throws a ZodError identifying `cwd` as the missing required field

### Requirement: Schema rejects unknown fields (strict mode)

The schema uses `.strict()` so any field not declared in the schema causes a validation failure.

#### Scenario: Unknown field is rejected
- **WHEN** a context object contains a field not declared in `RunContextSchema`
- **THEN** validation throws a ZodError identifying the unrecognized field

### Requirement: Optional fields may be absent

Fields marked optional (`sessionId`, `model`, `userId`, `featureFlags`) may be omitted without causing a validation failure.

#### Scenario: Context with only required field
- **WHEN** a context object contains only `cwd` and no optional fields
- **THEN** validation succeeds

### Requirement: Wrong type fails validation

A field present with an incorrect type causes a validation failure.

#### Scenario: cwd is not a string
- **WHEN** `cwd` is set to a number or boolean
- **THEN** validation throws a ZodError identifying `cwd` as having the wrong type

### Requirement: Call-site validation fails closed

The call site validates the assembled context against `RunContextSchema` before passing it to the agent. A validation failure halts the run with a descriptive error.

#### Scenario: Invalid context stops the run
- **WHEN** the assembled context fails schema validation
- **THEN** the run is halted and a descriptive error is thrown (no silent pass-through)

#### Scenario: Valid context passes through unchanged
- **WHEN** the assembled context passes schema validation
- **THEN** the validated context is passed to the agent without modification

### Requirement: No secret fields in schema

The schema must not declare any field that holds a secret or credential. This is enforced by documentation and code review, not runtime scanning.

#### Scenario: Schema documentation states security intent
- **WHEN** a developer reads the schema source
- **THEN** a comment explicitly states that no secret fields should be declared
