# streaming-interruption Specification

## Purpose
TBD - created by archiving change graceful-streaming-interruption. Update Purpose after archive.

## Requirements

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

### Requirement: The system SHALL recognize intentional interruptions regardless of error type

The system SHALL use an explicit intent signal to distinguish intentional interruptions from unexpected errors, rather than relying on error type detection.

#### Scenario: Ref flag prevents error display for non-AbortError interruptions
- **WHEN** the abort signal triggers and throws an error with a non-standard name (e.g., DOMException)
- **THEN** the system SHALL check the intentional abort flag before deciding to display an error
- **THEN** the system SHALL suppress the error message if the flag indicates intentional interruption

#### Scenario: Error messages are shown for non-intentional failures
- **WHEN** a streaming response fails due to a network error or LLM API error (not user-initiated)
- **THEN** the system SHALL display an error message to the user
- **THEN** the intentional abort flag SHALL be false, allowing the error path to execute

### Requirement: The streaming function SHALL throw a named AbortError when the signal is already aborted

When `callReactAgentStreaming()` is entered with an already-aborted signal, the system SHALL throw an error with `name === "AbortError"` to provide a consistent error type for downstream handlers.

#### Scenario: Early abort check throws named AbortError
- **WHEN** `callReactAgentStreaming()` is called with an already-aborted signal
- **THEN** the function SHALL throw an error with `name === "AbortError"`
- **THEN** the error SHALL include a descriptive message indicating the stream was interrupted

#### Scenario: Normal abort signal check inside stream loop
- **WHEN** the abort signal is triggered during streaming (after stream initialization)
- **THEN** the function SHALL check `signal.aborted` at the start of each iteration
- **THEN** the function SHALL clean up any pending tool calls and return early

### Requirement: Non-streaming operations SHALL be interruptible via ESC

When the user presses ESC during a non-streaming operation (file write, search, query), the system SHALL cancel the operation and return to the main prompt.

#### Scenario: ESC interrupts file write operation
- **WHEN** the agent is writing a file and the user presses ESC
- **THEN** the system SHALL cancel the file write operation
- **THEN** the system SHALL clean up any partial writes or temporary files
- **THEN** the system SHALL display "[interrupted]" status
- **THEN** the system SHALL return to the main prompt

#### Scenario: ESC interrupts search/query operation
- **WHEN** the agent is performing a search or query and the user presses ESC
- **THEN** the system SHALL cancel the search/query operation
- **THEN** the system SHALL display "[interrupted]" status
- **THEN** the system SHALL return to the main prompt

### Requirement: Visual feedback SHALL be provided on all interrupts

When any operation is interrupted (streaming or non-streaming), the system SHALL display visual feedback to confirm the interrupt was received.

#### Scenario: Visual feedback on streaming interrupt
- **WHEN** a streaming operation is interrupted
- **THEN** the system SHALL display "Interrupted." in the status area

#### Scenario: Visual feedback on non-streaming interrupt
- **WHEN** a non-streaming operation is interrupted
- **THEN** the system SHALL display "[interrupted]" or "[cancelled]" in the status area

#### Scenario: Visual feedback duration
- **WHEN** visual feedback is displayed after an interrupt
- **THEN** the feedback SHALL be visible for approximately 2 seconds
- **THEN** the feedback SHALL fade out or be replaced by the next status message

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
