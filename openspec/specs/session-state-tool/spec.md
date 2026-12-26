# session-state-tool Specification

## Purpose

The `session` domain tool's `state` action reads a thread's persisted message history and effective context window from the checkpointer, so the agent can recall its own prior actions as a lookup instead of re-deriving them from present state.

## Requirements

### Requirement: Session state action returns persisted history

The `session` domain tool SHALL provide a `state` action that returns the current thread's persisted message history from the checkpointer.

#### Scenario: Retrieve full history

- **WHEN** the agent invokes the `session` tool with action `state`
- **THEN** the tool returns the full, uncompacted message history for the current thread

#### Scenario: Retrieve history for a specific thread

- **WHEN** the agent invokes the `session` tool with action `state` and a `thread_id`
- **THEN** the tool returns the persisted message history for the specified thread

### Requirement: Session state action returns effective context window

The `session` tool's `state` action SHALL also return the effective context window computed from the persisted state.

#### Scenario: Effective window returned

- **WHEN** the agent invokes the `session` tool with action `state`
- **THEN** the tool returns the effective context window alongside the full history

### Requirement: Session state action handles missing thread

The `session` tool's `state` action SHALL return an empty result when no persisted state exists for the requested thread.

#### Scenario: Missing thread returns empty

- **WHEN** the agent invokes the `session` tool with action `state` for a thread with no persisted state
- **THEN** the tool returns an empty history and empty effective window
