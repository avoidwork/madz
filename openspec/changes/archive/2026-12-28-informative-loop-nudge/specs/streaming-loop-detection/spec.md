# Spec Delta

## ADDED Requirements

### Requirement: Loop Context Capture and Propagation
The system SHALL capture what triggered a loop flag at the moment the flag is raised — the repeated tool name and target for tool-call loops, or the matched repeated chain or run for text loops — and SHALL propagate that context through the detector verdict, the stream consumption result, and the agent turn result, so the caller can compose an informative nudge. Context SHALL be captured at flag time, because the stream is abandoned when a loop is flagged.

#### Scenario: Tool-call loop carries tool context
- **WHEN** a repeated identical tool call is flagged
- **THEN** the loop context identifies the repeated tool by name

#### Scenario: Text loop carries the repeated content
- **WHEN** a recurring word chain or repeated run is flagged
- **THEN** the loop context carries the matched repeated sequence

#### Scenario: Context survives stream abandonment
- **WHEN** a loop is flagged and the stream is abandoned
- **THEN** the loop context is still returned to the caller, because it was captured at flag time

#### Scenario: Late verdicts carry context
- **WHEN** a loop is flagged by a check that completed after the stream ended and the verdict is collected at turn end
- **THEN** the collected verdict carries the loop context

#### Scenario: Context is additive and backward compatible
- **WHEN** a caller consumes the detector verdict or the stream consumption result without using the loop context
- **THEN** the existing boolean loop-detected behavior is unchanged

## MODIFIED Requirements

### Requirement: Silent Loop Nudge
The system SHALL inject a silent nudge into the streaming pipeline when a loop is detected, following the existing RECURSION_LIMIT_MESSAGE pattern. When loop context is available, the nudge SHALL describe what looped (see the Loop Context Capture and Propagation requirement); otherwise it SHALL fall back to the generic "You're looping" message.

#### Scenario: Nudge is emitted as special event
- **WHEN** a loop is detected
- **THEN** the system emits a `{ type: 'loop_detected' }` event into the streaming callback pipeline

#### Scenario: Tool-loop nudge names the tool
- **WHEN** a tool-call loop is flagged and the loop context carries the repeated tool name
- **THEN** the nudge sent to the model names that tool and asks for a different approach

#### Scenario: Text-loop nudge indicates repetition
- **WHEN** a text loop is flagged and the loop context carries the repeated content
- **THEN** the nudge indicates the model is repeating the same text, with any quote length-bounded

#### Scenario: Nudge falls back when context is missing
- **WHEN** a loop is flagged but no loop context is available
- **THEN** the nudge is the generic "You're looping" message

#### Scenario: Nudge is silent and non-disruptive
- **WHEN** a loop_detected event is received by the TUI
- **THEN** the nudge is displayed silently without interrupting the stream or confusing the user

#### Scenario: Nudge follows existing pattern
- **WHEN** the loop nudge is injected
- **THEN** it uses the same message handling pattern as the historical RECURSION_LIMIT_MESSAGE nudge (the original `react.js` implementation no longer exists; the pattern lives on in the stream consumption layer)