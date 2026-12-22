# Spec Delta

## ADDED Requirements

### Requirement: Interrupt SHALL preserve the conversation baseline and prior history

When a streaming response is interrupted, the system SHALL drop only the aborted turn's partial assistant output and dangling tool calls while preserving all prior conversation history, so the conversation continues linearly from the last complete turn.

#### Scenario: Interrupt drops only the aborted turn's partial output
- **WHEN** the user interrupts a streaming response mid-turn
- **THEN** the system SHALL remove the aborted turn's partial assistant message from the thread
- **THEN** the system SHALL preserve all prior conversation history
- **THEN** the next message SHALL continue from the last complete turn

#### Scenario: Interrupt during a clarify pause preserves the pause state
- **WHEN** the user interrupts a turn that was paused on a clarify question
- **THEN** the system SHALL preserve the clarify pause state so the conversation does not resume from the wrong point
- **THEN** the system SHALL NOT drop state the conversation still needs

### Requirement: Thread state SHALL stay consistent with the displayed conversation after an interrupt

After an interrupt, the checkpointer thread state SHALL match the in-memory conversation that the TUI displays, so no ghost conversation or duplicate/echoed message appears.

#### Scenario: No duplicate message after interrupt
- **WHEN** the user interrupts a streaming response and then sends a new message
- **THEN** the system SHALL NOT display a duplicate or echoed message
- **THEN** the displayed conversation SHALL match the actual thread state

#### Scenario: Thread state matches displayed conversation after interrupt
- **WHEN** the user interrupts a streaming response
- **THEN** the checkpointer thread state SHALL be reconciled with the in-memory conversation
- **THEN** the next turn SHALL continue from the intended baseline

## MODIFIED Requirements

### Requirement: Intentional streaming interruptions SHALL not display error messages to the user

When a user sends a new message while the agent is streaming a response, the system SHALL handle the interruption gracefully by displaying a clean "Interrupted." status message instead of an error message.

#### Scenario: User interrupts streaming with new message
- **WHEN** the agent is streaming a response and the user sends a new message
- **THEN** the system SHALL abort the current stream and display "Interrupted." status
- **THEN** the system SHALL NOT display an error message to the user

#### Scenario: Intentional interrupt preserves cleanup behavior
- **WHEN** the user interrupts streaming
- **THEN** the system SHALL remove any orphaned tool-call messages from session state
- **THEN** the system SHALL clear the partial streaming assistant message from the UI
- **THEN** the system SHALL reset the abort controller and streaming flags
- **THEN** the system SHALL restore the thread to the turn baseline, preserving prior history
