# Spec Delta

## ADDED Requirements

### Requirement: No resize control frame is sent or processed
The system SHALL NOT send or process a resize control message over the WebSocket relay. The browser client SHALL NOT emit a JSON `{type:"resize", cols, rows}` frame, and the relay SHALL NOT intercept or route any such frame to the shell or to the user input panel as typed input. The terminal simply does not resize; no resize frame pollutes or misroutes input.

#### Scenario: Client does not send a resize frame
- **WHEN** the browser terminal is resized
- **THEN** the client does not send a JSON resize control frame over the WebSocket

#### Scenario: Relay does not intercept a resize frame
- **WHEN** a message arrives on the WebSocket
- **THEN** the relay writes it to the shell as raw input without treating it as a resize control frame
