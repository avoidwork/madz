# Spec Delta

## MODIFIED Requirements

### Requirement: Command routing and streaming

The transport SHALL route validated commands to the engine and stream canonical events back to the connected client, supporting interrupt/resume and abort across the boundary. The `abort` command SHALL be routed to the engine's real abort capability — interrupting the in-flight turn — and SHALL NOT perform baseline restoration itself. The transport SHALL report in its result frame whether a turn was actually interrupted. When a client connection drops mid-turn, the transport SHALL invoke the engine's abort capability so the in-flight turn is interrupted and the thread remains consistent for reconnection.

#### Scenario: Full turn over the wire

- **WHEN** an authenticated client sends a message command
- **THEN** the client receives the canonical event sequence for the turn, including any clarify interrupt, and can resume or abort

#### Scenario: Transport drop

- **WHEN** a client connection drops mid-turn
- **THEN** the transport invokes the engine's abort capability, interrupting the in-flight turn, and the thread remains consistent for reconnection

#### Scenario: Abort command interrupts the in-flight turn

- **WHEN** an authenticated client sends an abort command while a turn is in flight
- **THEN** the transport invokes the engine's abort capability (not baseline restoration) and replies with a result frame reporting that a turn was interrupted

#### Scenario: Abort command with no in-flight turn

- **WHEN** an authenticated client sends an abort command while no turn is running
- **THEN** the transport replies with a result frame reporting that nothing was interrupted
