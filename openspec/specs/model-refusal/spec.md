# model-refusal Specification

## Purpose

Detect and surface model refusals so the harness distinguishes a genuine completion from a content-filter or refusal stop, raising a structured error for the orchestrator and reporting subagent refusals as task results.

## Requirements

### Requirement: Detect model refusals
The system SHALL detect a model refusal from a refusal signal in the provider layer, including a `stop_reason`/`finish_reason` of `content_filter` or `refusal`, or a refusal payload.

#### Scenario: Content filter finish reason
- **WHEN** a model response carries `finish_reason` of `content_filter`
- **THEN** the system identifies it as a refusal

#### Scenario: Refusal finish reason
- **WHEN** a model response carries `finish_reason` of `refusal`
- **THEN** the system identifies it as a refusal

#### Scenario: Refusal payload
- **WHEN** a model response carries a refusal payload
- **THEN** the system identifies it as a refusal

#### Scenario: Non-refusal finish reason
- **WHEN** a model response carries a non-refusal `finish_reason` such as `stop`
- **THEN** the system does not identify it as a refusal

### Requirement: Raise on orchestrator refusal
The system SHALL raise a domain-specific `ModelRefusalError` (extending `Error`) when the orchestrator's message turn ends on a refusal, instead of ending the run as if it succeeded.

#### Scenario: Orchestrator refusal raises
- **WHEN** the orchestrator's message turn ends on a refusal finish reason
- **THEN** the system raises a `ModelRefusalError`

#### Scenario: Non-refusal turn completes
- **WHEN** the orchestrator's message turn ends on a non-refusal finish reason
- **THEN** the system completes the turn normally without raising

### Requirement: Surface subagent refusals as task results
The system SHALL surface a subagent refusal as the subagent's task result rather than raising, so the orchestrator continues.

#### Scenario: Subagent refusal is a task result
- **WHEN** a subagent's message turn ends on a refusal
- **THEN** the system records the refusal as the subagent's task result and the orchestrator continues

### Requirement: Log refusals without PII
The system SHALL log refusals at structured JSON level with no personally identifiable information via the existing logger.

#### Scenario: Refusal is logged
- **WHEN** a refusal is detected
- **THEN** the system logs it at structured JSON level with no PII
