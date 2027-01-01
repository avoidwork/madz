# Spec Delta: code-interpreter

## MODIFIED Requirements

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