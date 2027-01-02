# Spec Delta

## MODIFIED Requirements

### Requirement: Command routing and streaming

The transport SHALL route validated commands to the engine and stream canonical events back to the connected client, supporting interrupt/resume and abort across the boundary. The `abort` command SHALL be routed to the engine's real abort capability — interrupting the in-flight turn — and SHALL NOT perform baseline restoration itself. The transport SHALL report in its result frame whether a turn was actually interrupted. Every outbound stream event SHALL be validated against the canonical event schema before transmission, and an event that fails validation SHALL be logged and handled per the schema's fallback rule rather than silently transmitted.

#### Scenario: Full turn over the wire

- **WHEN** an authenticated client sends a message command
- **THEN** the client receives the canonical event sequence for the turn, including any clarify interrupt, and can resume or abort

#### Scenario: Transport drop

- **WHEN** a client connection drops mid-turn
- **THEN** the engine's turn handling follows the abort semantics and the thread remains consistent for reconnection

#### Scenario: Abort command interrupts the in-flight turn

- **WHEN** an authenticated client sends an abort command while a turn is in flight
- **THEN** the transport invokes the engine's abort capability (not baseline restoration) and replies with a result frame reporting that a turn was interrupted

#### Scenario: Abort command with no in-flight turn

- **WHEN** an authenticated client sends an abort command while no turn is running
- **THEN** the transport replies with a result frame reporting that nothing was interrupted

#### Scenario: Valid stream event

- **WHEN** the engine emits a stream event conforming to the canonical schema
- **THEN** the transport validates it and transmits it to the connected client

#### Scenario: Unknown stream event type

- **WHEN** the engine emits a stream event that fails validation against the canonical schema
- **THEN** the transport logs the event and handles it per the schema's fallback rule rather than silently transmitting it
