# run-reconnection Specification

## Purpose

Provides a reconnection protocol with short-lived run-scoped tokens, exponential backoff, and event replay from the last acknowledged position to recover from client disconnections.

## Requirements

### Requirement: Reconnection token generation

The system SHALL generate a short-lived reconnection token scoped to a specific run at run start.

#### Scenario: Token issued at run start
- **WHEN** a run is started
- **THEN** a reconnection token is generated with a TTL (default 30 seconds) scoped to that run's ID

#### Scenario: Token expiry
- **WHEN** a reconnection attempt is made after the token's TTL has elapsed
- **THEN** the reconnection is rejected

### Requirement: Token validation on reconnect

The system SHALL validate reconnection tokens against the run's thread ownership to prevent run hijacking.

#### Scenario: Valid token reconnect
- **WHEN** a client presents a valid, unexpired token for a run it owns
- **THEN** the reconnection is accepted and event replay begins

#### Scenario: Forged token rejected
- **WHEN** a client presents a token that does not match any active run
- **THEN** the reconnection is rejected with an authentication error

#### Scenario: Token reuse prevention
- **WHEN** a token that has already been used for a successful reconnection is presented again
- **THEN** the reconnection is rejected

### Requirement: Exponential backoff reconnection

The system SHALL support automatic reconnection with exponential backoff and configurable attempt limits.

#### Scenario: Successful reconnection within attempts
- **WHEN** a client disconnects and reconnects within the backoff window
- **THEN** the reconnection succeeds and event replay resumes from the last acknowledged position

#### Scenario: Max attempts exhausted
- **WHEN** all reconnection attempts (default 5) are exhausted
- **THEN** the system emits a `reconnect_failed` event and stops retrying

#### Scenario: Configurable backoff parameters
- **WHEN** backoff parameters are configured (base delay, max attempts)
- **THEN** the reconnection logic uses those values instead of defaults

### Requirement: Event replay on reconnect

The system SHALL replay buffered events from the last acknowledged sequence number on successful reconnection.

#### Scenario: Replay from acknowledged position
- **WHEN** a client reconnects with lastAckSeq=N
- **THEN** all buffered events with sequence > N are delivered before live streaming resumes

#### Scenario: Idempotent replay
- **WHEN** a client reconnects multiple times with the same lastAckSeq
- **THEN** each reconnection delivers the same events from that position
