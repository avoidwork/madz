# Spec Delta

## ADDED Requirements

### Requirement: Run status endpoint

The system SHALL expose a `GET /runs/:id/status` endpoint that returns the current state of a run as JSON without requiring a streaming connection.

#### Scenario: Poll running run status
- **WHEN** an authenticated client requests `GET /runs/:id/status` for a running run
- **THEN** the system returns JSON with `runId`, `status`, `threadId`, `createdAt`, `updatedAt`, `eventCount`, and `lastSeq`

#### Scenario: Poll completed run status
- **WHEN** an authenticated client requests `GET /runs/:id/status` for a completed run
- **THEN** the system returns JSON with status `completed` and final timestamps

#### Scenario: Poll unknown run
- **WHEN** an authenticated client requests `GET /runs/:id/status` for a non-existent run ID
- **THEN** the system returns HTTP 404

#### Scenario: Poll unauthorized run
- **WHEN** an authenticated client requests `GET /runs/:id/status` for a run it does not own
- **THEN** the system returns HTTP 403

#### Scenario: Unauthenticated request
- **WHEN** an unauthenticated client requests `GET /runs/:id/status`
- **THEN** the system returns HTTP 401