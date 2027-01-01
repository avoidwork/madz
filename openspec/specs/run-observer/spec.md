# run-observer Specification

## Purpose

Enables multiple clients to observe the same active run simultaneously as read-only participants with identical event streams.

## Requirements

### Requirement: Observer join

The system SHALL allow authenticated clients to join an active run as read-only observers.

#### Scenario: Successful observer join
- **WHEN** an authenticated client requests to join a run as an observer
- **THEN** the client receives the current event replay and subsequent live events

#### Scenario: Join with authentication required
- **WHEN** an unauthenticated client requests to join a run
- **THEN** the join request is rejected with an authentication error

#### Scenario: Join unknown run
- **WHEN** a client requests to join a run that does not exist
- **THEN** the join request is rejected with a not-found response

### Requirement: Read-only observer constraints

Observers SHALL NOT be able to mutate run state, send messages, or cancel the run.

#### Scenario: Observer attempts to send message
- **WHEN** an observer attempts to send a message to the run
- **THEN** the request is rejected with a forbidden response

#### Scenario: Observer attempts to cancel run
- **WHEN** an observer attempts to cancel the run
- **THEN** the request is rejected with a forbidden response

### Requirement: Event fan-out to multiple observers

The system SHALL deliver identical event sequences to all connected observers of a run.

#### Scenario: Multiple observers receive same events
- **WHEN** two or more observers are connected to the same run
- **THEN** each observer receives the same sequence of events in the same order

#### Scenario: Observer disconnects
- **WHEN** an observer disconnects from a run
- **THEN** the observer is removed from the fan-out set and other observers continue receiving events

#### Scenario: All observers leave
- **WHEN** all observers disconnect from a run
- **THEN** event buffering continues (the run is not affected)
