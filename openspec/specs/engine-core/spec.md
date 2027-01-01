# engine-core Specification

## Purpose

Defines the headless engine lifecycle: bootstrap of all subsystems, turn dispatch, interrupt/resume/abort, provider switching, context compaction, session listing, and shutdown — exposed as a plain capability object that any frontend can consume without rendering a UI.

## Requirements

### Requirement: Engine factory

The system SHALL provide an engine factory that initializes all subsystems (config, telemetry, scheduler, skills, memory, session state, checkpointer, orchestrator) and returns a capability object. The factory SHALL be idempotent: repeated initialization requests share one run.

#### Scenario: Engine boots headless

- **WHEN** the engine factory is invoked without any frontend attached
- **THEN** all subsystems initialize and the capability object is returned without error

#### Scenario: Repeated initialization

- **WHEN** the engine factory is invoked a second time while the first run is in progress or complete
- **THEN** the same capability object is returned and subsystems are not re-initialized

### Requirement: Turn dispatch

The engine SHALL accept a user message and stream the agent's response through a callback, emitting the canonical event types (message, reasoning, tool, clarify, subagent). The engine SHALL support aborting an in-flight turn via an abort signal.

#### Scenario: Dispatch a message

- **WHEN** a frontend dispatches a user message
- **THEN** the engine streams events to the registered callback and returns the turn result

#### Scenario: Abort mid-turn

- **WHEN** a frontend aborts an in-flight turn
- **THEN** the stream stops, the turn's partial output is discarded per the turn-baseline rules, and the thread remains consistent for the next message

### Requirement: Interrupt resume

The engine SHALL resume a paused agent (clarify interrupt) with the user's answer, validating the answer against the interrupt's declared decision set when one exists, failing closed on anything outside it.

#### Scenario: Resume with a valid answer

- **WHEN** a frontend resumes a paused interrupt with an answer inside the declared decision set
- **THEN** the agent continues on the same thread and streams the continuation

#### Scenario: Resume with an invalid answer

- **WHEN** a frontend resumes with an answer outside the declared decision set, or a set was expected but none is pending
- **THEN** the resume is refused with an error and the thread state is unchanged

### Requirement: Provider switching

The engine SHALL switch the active LLM provider at runtime, rebuilding the orchestrator against the same checkpointer so the current thread and history are preserved.

#### Scenario: Switch provider mid-session

- **WHEN** a frontend requests a provider switch to a configured provider
- **THEN** subsequent turns run on the new provider and the existing thread history remains intact

#### Scenario: Switch to an unconfigured provider

- **WHEN** a frontend requests a provider that is not configured
- **THEN** the switch is refused with an error and the active provider is unchanged

### Requirement: Session and context introspection

The engine SHALL list persisted sessions and report context usage (effective message window) for the current thread.

#### Scenario: List sessions

- **WHEN** a frontend requests the session list
- **THEN** the engine returns the persisted sessions with identifiers and metadata

#### Scenario: Context stats

- **WHEN** a frontend requests context usage
- **THEN** the engine returns the effective (summarization-adjusted) message window for the current thread

### Requirement: Shutdown

The engine SHALL shut down all subsystems (GC manager, loop detector pool, listeners, MCP adapters, telemetry) idempotently.

#### Scenario: Shutdown after use

- **WHEN** a frontend triggers shutdown
- **THEN** all subsystems release their resources and repeated shutdown requests are no-ops
