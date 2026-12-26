# Spec Delta

## Purpose

Lets the agent read its own persisted message history and effective context window from the checkpointer, so it can recall its prior actions as a lookup rather than re-deriving them from present state.

## ADDED Requirements

### Requirement: session state returns full message history

The `session` tool's `state` action SHALL return the agent's full, uncompacted message history from the checkpointer when invoked with a valid thread.

#### Scenario: Full history returned for a valid thread

- **WHEN** the `state` action is invoked with a `threadId` that has persisted state
- **THEN** the tool returns a structured object with `ok` set to `true` and a `messages` array containing the full message history

#### Scenario: Missing thread returns empty result

- **WHEN** the `state` action is invoked for a thread with no persisted state
- **THEN** the tool returns a structured object with `ok` set to `true` and an empty `messages` array

### Requirement: session state returns effective context window

The `session` tool's `state` action SHALL also return the effective context window (the summary plus recent tail the model currently sees) alongside the full history.

#### Scenario: Effective window computed from summarization event

- **WHEN** the `state` action is invoked and the thread has a `_summarizationEvent`
- **THEN** the tool returns the effective window computed via `getEffectiveMessages`, reflecting the summary and the messages after the cutoff

#### Scenario: Effective window equals full history without summarization

- **WHEN** the `state` action is invoked and the thread has no `_summarizationEvent`
- **THEN** the effective window equals the full message history

### Requirement: session state returns structured failure object

The `session` tool's `state` action SHALL return a native structured object with an `ok` boolean field set to `false` and an `error` string field carrying a human-readable message on failure.

#### Scenario: Agent state unavailable

- **WHEN** the `state` action cannot access the agent state (e.g. no agent instance or checkpointer configured)
- **THEN** the tool returns a structured object with `ok` set to `false` and an `error` message
