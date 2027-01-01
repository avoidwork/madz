# code-interpreter Specification

## Purpose

Provides a sandboxed, in-process JavaScript/TypeScript interpreter tool that lets an agent write and execute code in an isolated runtime, with bounded execution time and output to control what reaches model context.

## Requirements

### Requirement: Agent can execute code in a sandboxed interpreter

The system SHALL provide a `codeInterpreter` tool that lets an agent write and execute JavaScript/TypeScript code in an isolated, in-process sandboxed runtime, returning the computed result. The orchestrator's code-interpreter middleware SHALL activate the subagent bridge so the REPL exposes a `task()` global for programmatic subagent dispatch, with dispatchable subagent types gated by the configured allowlist and concurrency bounded by the configured limit.

#### Scenario: Execute a computation

- **WHEN** the agent invokes `codeInterpreter` with valid code that computes a value
- **THEN** the system executes the code in the sandboxed runtime and returns the computed result

#### Scenario: Execute TypeScript code

- **WHEN** the agent invokes `codeInterpreter` with TypeScript code containing type annotations
- **THEN** the system strips the type syntax and executes the code, returning the result

#### Scenario: Invalid code returns a structured error

- **WHEN** the agent invokes `codeInterpreter` with code that throws at runtime
- **THEN** the system returns a structured error result rather than throwing

#### Scenario: Orchestrator REPL exposes task() dispatch

- **WHEN** the orchestrator's code-interpreter middleware evaluates code that calls `task()` with a dispatchable subagent type
- **THEN** the subagent is dispatched and its report is returned to the code

#### Scenario: Standalone tool remains isolated

- **WHEN** the standalone first-class `codeInterpreter` tool executes code
- **THEN** no subagent dispatch capability is exposed, preserving its isolated runtime

### Requirement: Execution is bounded by a timeout

The system SHALL enforce a per-call execution timeout on the interpreter so that runaway or infinite-loop code is aborted.

#### Scenario: Infinite loop is aborted

- **WHEN** the agent invokes `codeInterpreter` with code that loops indefinitely
- **THEN** the system aborts execution at the timeout and returns a structured timeout error

#### Scenario: Timeout is configurable per call

- **WHEN** the agent invokes `codeInterpreter` with an explicit `timeoutMs`
- **THEN** the system uses that timeout for the call

### Requirement: Output is capped to bound model context

The system SHALL cap the interpreter's console output and result so that a single call cannot flood model context.

#### Scenario: Output is truncated at the cap

- **WHEN** the agent invokes `codeInterpreter` with code that produces output exceeding the configured cap
- **THEN** the system truncates the output at the cap and returns a truncated result

### Requirement: Input is validated

The system SHALL validate all `codeInterpreter` input against a schema, rejecting malformed input with a structured error.

#### Scenario: Missing code is rejected

- **WHEN** the agent invokes `codeInterpreter` without a `code` string
- **THEN** the system returns a structured validation error

#### Scenario: Invalid option values are rejected

- **WHEN** the agent invokes `codeInterpreter` with an invalid `timeoutMs` or `maxResultChars` value
- **THEN** the system returns a structured validation error

### Requirement: Tool registers under sandbox permissions

The system SHALL register the `codeInterpreter` tool only when its required sandbox permissions are enabled.

#### Scenario: Tool registers when permissions enabled

- **WHEN** the tool registry is built with the `codeInterpreter` permissions enabled
- **THEN** the `codeInterpreter` tool is present in the built tool set

#### Scenario: Tool is absent when permissions disabled

- **WHEN** the tool registry is built without the `codeInterpreter` permissions
- **THEN** the `codeInterpreter` tool is absent from the built tool set
