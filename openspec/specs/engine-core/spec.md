# engine-core Specification

## Purpose

Defines the headless engine lifecycle: bootstrap of all subsystems, turn dispatch, interrupt/resume/abort, provider switching, context compaction, session listing, and shutdown — exposed as a plain capability object that any frontend can consume without rendering a UI.

## Requirements

### Requirement: Engine factory

The system SHALL provide an engine factory that initializes all subsystems (config, telemetry, scheduler, skills, memory, session state, checkpointer, orchestrator, GC, cron, Slack, onboarding) and returns a capability object. The factory SHALL be idempotent: repeated initialization requests share one run.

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

### Requirement: Engine abort capability

The engine SHALL expose an `abort()` capability that interrupts the in-flight turn by cancelling its agent stream via a per-turn abort signal. When no turn is in flight, `abort()` SHALL be a no-op that reports no interruption and never fails. After an aborted turn's stream settles, the engine SHALL restore the turn baseline so the thread remains consistent for the next message.

#### Scenario: Abort with no in-flight turn

- **WHEN** a frontend calls abort while no turn is running
- **THEN** the call reports that nothing was interrupted and no state is changed

#### Scenario: Double abort

- **WHEN** a frontend calls abort twice while a turn is in flight
- **THEN** neither call fails and the turn is interrupted exactly once

#### Scenario: Abort racing turn completion

- **WHEN** an abort arrives as the in-flight turn is completing
- **THEN** the abort does not affect any subsequent turn and the completed turn's result stands

### Requirement: Caller-supplied abort signals

The engine's turn entry points SHALL accept an optional caller-supplied abort signal; when that signal aborts, the in-flight turn's stream SHALL be cancelled through the same per-turn abort mechanism as `abort()`.

#### Scenario: Caller signal aborts the turn

- **WHEN** an in-process caller passes an abort signal to a turn and then aborts it
- **THEN** the turn's agent stream is cancelled and the turn settles without running to completion

### Requirement: Abort is scoped to the current session thread

The engine's abort capability SHALL only ever affect the engine's current turn on its active session thread. Abort state SHALL NOT be addressable by connection, session id, or any client-supplied identifier, so one frontend connection cannot disturb another session's turn.

#### Scenario: No cross-session abort handle

- **WHEN** a frontend sends an abort command
- **THEN** the engine interrupts only its own current turn, and no identifier in the command can target another turn or session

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

The engine SHALL shut down all subsystems (GC manager, loop detector pool, listeners, MCP adapters, telemetry, scheduler) idempotently.

#### Scenario: Shutdown after use

- **WHEN** a frontend triggers shutdown
- **THEN** all subsystems release their resources and repeated shutdown requests are no-ops
