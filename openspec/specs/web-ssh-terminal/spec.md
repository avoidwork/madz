# web-ssh-terminal Specification

## Purpose

Provides a browser-based SSH terminal relay served from the madz container, letting a user drive the container's shell or Ink TUI from a browser over a WebSocket transport.

## Requirements

### Requirement: Web server serves terminal frontend
The system SHALL serve a static terminal frontend at the web server root, and SHALL expose a WebSocket endpoint for the terminal relay.

#### Scenario: Terminal frontend served
- **WHEN** a client requests the web server root
- **THEN** the server responds with the terminal frontend HTML

#### Scenario: WebSocket endpoint available
- **WHEN** a client opens a WebSocket connection to the relay endpoint
- **THEN** the server accepts the upgrade and establishes the relay session

### Requirement: Local PTY relay mode
The system SHALL support a local PTY relay mode that spawns the container shell and pipes bytes bidirectionally between the browser terminal and the shell.

#### Scenario: Local PTY session opens
- **WHEN** a WebSocket connection is established in local mode
- **THEN** the server spawns the container shell as a PTY and pipes terminal input to and output from it

#### Scenario: Local PTY session closes
- **WHEN** the WebSocket connection closes in local mode
- **THEN** the server tears down the PTY session

### Requirement: Remote SSH relay mode
The system SHALL support a remote SSH relay mode that connects out to a configured SSH host and pipes bytes bidirectionally between the browser terminal and the SSH session.

#### Scenario: Remote SSH session opens
- **WHEN** a WebSocket connection is established in remote mode with valid credentials
- **THEN** the server connects to the configured SSH host and pipes terminal input to and output from the session

#### Scenario: Remote SSH session closes
- **WHEN** the WebSocket connection closes in remote mode
- **THEN** the server tears down the SSH session

### Requirement: Origin validation on WebSocket upgrade
The system SHALL validate the Origin header on every WebSocket upgrade against the configured allowed origins, and SHALL reject mismatches with a 403 response before opening the PTY or SSH session.

#### Scenario: Allowed origin accepted
- **WHEN** a WebSocket upgrade arrives with an Origin in the allowed origins list
- **THEN** the server accepts the upgrade and opens the session

#### Scenario: Disallowed origin rejected
- **WHEN** a WebSocket upgrade arrives with an Origin not in the allowed origins list
- **THEN** the server rejects the upgrade with a 403 response and does not open a session

### Requirement: Concurrent session cap
The system SHALL cap the number of concurrent terminal sessions, and SHALL reject new sessions when the cap is reached.

#### Scenario: Session cap reached
- **WHEN** the number of active sessions equals the configured maximum
- **THEN** the server rejects additional session requests

### Requirement: Idle session timeout
The system SHALL close terminal sessions that have been idle for longer than the configured idle timeout.

#### Scenario: Idle session closed
- **WHEN** a session has no activity for longer than the configured idle timeout
- **THEN** the server closes the session and tears down the PTY or SSH connection

### Requirement: No secrets in the web layer
The system SHALL NOT expose configuration, environment variables, or credentials over any web endpoint, and SHALL source remote-mode credentials only from environment variables.

#### Scenario: Credentials not exposed
- **WHEN** a client queries any web endpoint
- **THEN** the response contains no configuration, environment, or credential data

### Requirement: Untrusted remote-mode output
The system SHALL treat remote-mode terminal output as untrusted and SHALL NOT treat it as trusted local output.

#### Scenario: Remote output handled as untrusted
- **WHEN** remote-mode terminal output is received from the SSH host
- **THEN** the server relays it to the browser terminal without treating it as trusted local output
