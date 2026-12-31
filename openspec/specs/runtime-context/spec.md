# runtime-context Specification

## Purpose

Defines the typed, validated per-run runtime context contract for the deep agents orchestrator: which context fields exist, how they are validated at invocation time, and how they reach tools and subagents.

## Requirements

### Requirement: Typed runtime context schema

The system SHALL define a runtime context schema with the fields `userId` (string), `sessionId` (string), `featureFlags` (mapping of string keys to booleans), `model` (string), and `cwd` (string). All fields SHALL be optional, and the schema SHALL be exported so invocation sites and tests can reference it.

#### Scenario: Full context validates

- **WHEN** a context object provides all fields with correct types
- **THEN** the schema accepts it and every field is readable with its declared type

#### Scenario: Empty context validates

- **WHEN** a context object is empty (`{}`)
- **THEN** the schema accepts it because every field is optional

#### Scenario: Wrong field type is rejected

- **WHEN** a context object provides a field with the wrong type (e.g. `userId` as a number)
- **THEN** validation fails with a clear error before the run starts

### Requirement: Context schema wired into the orchestrator

The orchestrator SHALL pass the runtime context schema to the deep agents factory so context is validated at invocation time and propagated to subagents by the framework.

#### Scenario: Orchestrator passes the schema

- **WHEN** the orchestrator is created
- **THEN** the deep agents factory receives the runtime context schema as its context schema parameter

### Requirement: Invocation passes runtime context

The agent invocation path SHALL pass a context object built from available session metadata (session ID, active model, working directory) in the invoke options. Context SHALL contain only non-sensitive metadata and SHALL never contain secrets such as API keys or tokens.

#### Scenario: Context passed at invocation

- **WHEN** a turn is dispatched to the agent
- **THEN** the invoke options include a context object with the available session metadata fields

#### Scenario: Missing metadata leaves fields undefined

- **WHEN** a metadata field is unavailable at invocation time
- **THEN** the corresponding context field is absent (undefined) and the run proceeds without error

### Requirement: Unknown context fields are stripped

The context schema SHALL enforce strict allowlist semantics: fields not defined in the schema SHALL be stripped from the context before the run, preventing context injection of arbitrary data.

#### Scenario: Extra field stripped

- **WHEN** a context object contains a field not defined in the schema
- **THEN** the run proceeds with only the schema-defined fields present in the validated context

### Requirement: Context propagates to subagents

Validated runtime context SHALL be readable by tools via the tool runtime, and SHALL propagate to subagents spawned during the run.

#### Scenario: Tool reads typed context

- **WHEN** a tool executes during a run with context
- **THEN** the tool reads the validated context values from its runtime with the declared types
