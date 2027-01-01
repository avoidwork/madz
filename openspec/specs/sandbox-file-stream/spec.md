# sandbox-file-stream Specification

## Purpose

Provides WebSocket-based real-time streaming of file operation events from the agent to the sandbox IDE frontend, enabling live updates of the file tree and code viewer.

## Requirements

### Requirement: Sandbox WebSocket endpoint
The system SHALL expose a WebSocket endpoint for sandbox file event streaming, separate from the terminal relay WebSocket.

#### Scenario: Sandbox WebSocket connects
- **WHEN** a client opens a WebSocket connection to the sandbox events endpoint
- **THEN** the server accepts the connection and begins streaming file operation events

#### Scenario: Origin validation on sandbox WebSocket
- **WHEN** a WebSocket upgrade arrives with a disallowed Origin
- **THEN** the server rejects the connection with a 403 response

### Requirement: File operation events
The system SHALL emit events when the agent performs file read, write, delete, or create operations in the sandbox.

#### Scenario: Write event emitted
- **WHEN** the agent writes to a file in the sandbox
- **THEN** connected WebSocket clients receive a JSON event with type `file:write`, the relative file path, and a timestamp

#### Scenario: Read event emitted
- **WHEN** the agent reads a file in the sandbox
- **THEN** connected WebSocket clients receive a JSON event with type `file:read`, the relative file path, and a timestamp

#### Scenario: Delete event emitted
- **WHEN** the agent deletes a file in the sandbox
- **THEN** connected WebSocket clients receive a JSON event with type `file:delete`, the relative file path, and a timestamp

#### Scenario: Create event emitted
- **WHEN** the agent creates a new file in the sandbox
- **THEN** connected WebSocket clients receive a JSON event with type `file:create`, the relative file path, and a timestamp

### Requirement: Real-time frontend updates
The system SHALL update the file tree and code viewer in real-time based on received events.

#### Scenario: File tree updates on structural change
- **WHEN** a `file:create` or `file:delete` event is received
- **THEN** the file tree refreshes to reflect the new directory structure within 500ms

#### Scenario: Open file refreshes on write
- **WHEN** a `file:write` event is received for the currently-viewed file
- **THEN** the center panel reloads the file content to show the updated version

### Requirement: Reconnection handling
The system SHALL handle WebSocket disconnection gracefully and support reconnection.

#### Scenario: Client reconnects after disconnect
- **WHEN** the WebSocket connection drops and the client reconnects
- **THEN** the client receives subsequent events normally without requiring a page reload
