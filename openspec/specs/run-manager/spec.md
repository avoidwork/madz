# run-manager Specification

## Purpose

Manages the lifecycle of agent runs as background tasks, decoupling execution from client connection state so runs continue independently.

## Requirements

### Requirement: Run lifecycle management

The system SHALL manage run execution as background tasks independent of client connections. Each run SHALL have a unique identifier, an associated thread ID, and a status that transitions through defined states.

#### Scenario: Start a run
- **WHEN** a run is started with a valid thread ID and input
- **THEN** the system creates a run with status `pending`, assigns a unique run ID, and transitions to `running` when execution begins

#### Scenario: Run completes successfully
- **WHEN** the agent execution finishes without error
- **THEN** the run status transitions to `completed` and the completion timestamp is recorded

#### Scenario: Run fails
- **WHEN** the agent execution throws an error
- **THEN** the run status transitions to `failed` and the error is recorded

#### Scenario: Run is cancelled
- **WHEN** a cancel request is received for a running run
- **THEN** the run status transitions to `cancelled` and execution is aborted

### Requirement: Run state query

The system SHALL allow querying run state by run ID regardless of client connection status.

#### Scenario: Query existing run
- **WHEN** a valid run ID is provided
- **THEN** the system returns the run's current status, thread ID, creation time, and update time

#### Scenario: Query unknown run
- **WHEN** an unrecognized run ID is provided
- **THEN** the system returns a not-found indication

### Requirement: Run ownership validation

The system SHALL validate that a requesting client owns the run before granting access to run state or events.

#### Scenario: Owner accesses run
- **WHEN** the authenticated client that started the run requests its state
- **THEN** access is granted

#### Scenario: Non-owner accesses run
- **WHEN** an authenticated client that did not start the run requests its state
- **THEN** access is denied with a forbidden response
