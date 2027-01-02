# Spec Delta

## MODIFIED Requirements

### Requirement: Turn dispatch

The engine SHALL accept a user message and stream the agent's response through a callback, emitting the canonical event types (message, reasoning, tool, clarify, subagent). The engine SHALL support aborting an in-flight turn via an abort signal.

#### Scenario: Dispatch a message

- **WHEN** a frontend dispatches a user message
- **THEN** the engine streams events to the registered callback and returns the turn result

#### Scenario: Abort mid-turn

- **WHEN** a frontend aborts an in-flight turn
- **THEN** the stream stops, the turn's partial output is discarded per the turn-baseline rules, and the thread remains consistent for the next message

## ADDED Requirements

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