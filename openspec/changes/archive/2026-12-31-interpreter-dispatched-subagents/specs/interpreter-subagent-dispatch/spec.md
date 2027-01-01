# Spec Delta: interpreter-subagent-dispatch

## Purpose

Programmatic subagent dispatch from inside the QuickJS code interpreter: a `task()` global that lets the orchestrator fan work out to configured subagents, synthesize results in code, and compose multi-stage orchestration workflows in a single interpreter call.

## ADDED Requirements

### Requirement: Interpreter exposes a task() global for subagent dispatch

The system SHALL expose a `task()` global inside the orchestrator's QuickJS code interpreter REPL that dispatches a configured subagent and resolves with the subagent's final report.

#### Scenario: Dispatch a subagent from interpreter code

- **WHEN** interpreter code calls `await task({ description, subagentType })` with a configured subagent name
- **THEN** the system runs the named subagent with the given description and resolves with its final report (a string for text responses)

#### Scenario: Dispatch with a structured response schema

- **WHEN** interpreter code calls `task()` with a `responseSchema`
- **THEN** the resolved value is a typed JavaScript value matching the schema, not a JSON string

#### Scenario: Unknown subagent type is rejected

- **WHEN** interpreter code calls `task()` with a `subagentType` that is not a configured subagent
- **THEN** the dispatch fails with an error and no subagent run is started

### Requirement: Concurrent task() calls are bounded

The system SHALL bound the number of concurrent `task()` dispatches within a single interpreter evaluation; excess calls queue and resolve as permits free up.

#### Scenario: Fan-out within the concurrency cap

- **WHEN** interpreter code issues N concurrent `task()` calls where N is within the configured concurrency limit
- **THEN** all N dispatches run concurrently and each resolves with its subagent's report

#### Scenario: Fan-out beyond the concurrency cap

- **WHEN** interpreter code issues more concurrent `task()` calls than the configured limit
- **THEN** the excess calls queue and execute as earlier dispatches complete

#### Scenario: Invalid concurrency configuration is rejected

- **WHEN** the interpreter subagent concurrency configuration is not a positive integer
- **THEN** agent construction fails with a validation error rather than starting with an invalid limit

### Requirement: Subagent dispatch is gated by an allowlist

The system SHALL enforce a configurable allowlist of dispatchable subagent types; when an allowlist is configured, dispatches outside it are rejected before the subagent runs. When no allowlist is configured, all configured subagents are dispatchable.

#### Scenario: Dispatch inside the allowlist succeeds

- **WHEN** an allowlist is configured and interpreter code dispatches an allowlisted subagent type
- **THEN** the dispatch proceeds normally

#### Scenario: Dispatch outside the allowlist is rejected

- **WHEN** an allowlist is configured and interpreter code dispatches a subagent type outside it
- **THEN** the dispatch is rejected with a clear error and no subagent run is started

#### Scenario: Invalid allowlist configuration is rejected

- **WHEN** the allowlist contains empty strings, non-strings, or duplicates
- **THEN** agent construction fails with a validation error

### Requirement: Recursive dispatch is prevented

The system SHALL prevent recursive subagent spawning through the interpreter: a `task()` dispatch may not re-enter the REPL session that started it, and dispatched subagents do not receive the interpreter middleware.

#### Scenario: REPL re-entry from inside a dispatch is blocked

- **WHEN** a `task()` dispatch attempts to evaluate code on the same REPL session that is awaiting it
- **THEN** the re-entry is rejected with a busy-session error

### Requirement: Orchestration patterns are documented

The system SHALL document the supported orchestration patterns (fan-out/synthesize, classify-and-act, adversarial verification, tournament, loop-until-done) where the interpreter subagent bridge is configured, so operators and agents understand the dispatch model.

#### Scenario: Patterns documented at the wiring site

- **WHEN** a developer inspects the code-interpreter middleware wiring
- **THEN** the five orchestration patterns are documented in comments or the injected prompt configuration