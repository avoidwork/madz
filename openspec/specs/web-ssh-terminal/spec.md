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

### Requirement: Local PTY relay
The system SHALL spawn the container shell as a local PTY and pipe bytes bidirectionally between the browser terminal and the shell.

#### Scenario: PTY session opens
- **WHEN** a WebSocket connection is established
- **THEN** the server spawns the container shell as a PTY and pipes terminal input to and output from it

#### Scenario: PTY session closes
- **WHEN** the WebSocket connection closes
- **THEN** the server tears down the PTY session

### Requirement: Origin validation on WebSocket upgrade
The system SHALL validate the Origin header on every WebSocket upgrade against the configured allowed origins, and SHALL reject mismatches with a 403 response before opening the PTY session.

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

### Requirement: No secrets in the web layer
The system SHALL NOT expose configuration, environment variables, or credentials over any web endpoint.

#### Scenario: Credentials not exposed
- **WHEN** a client queries any web endpoint
- **THEN** the response contains no configuration, environment, or credential data

### Requirement: Client auto-reconnect
The browser client SHALL re-establish the WebSocket connection with a small backoff when the connection closes, instead of terminating the session.

#### Scenario: Transient close triggers reconnect
- **WHEN** the WebSocket connection closes unexpectedly
- **THEN** the client re-establishes the WebSocket connection with a small backoff

#### Scenario: Reconnect backoff is bounded
- **WHEN** the client repeatedly fails to reconnect
- **THEN** the client backs off with a capped delay rather than hammering the server

### Requirement: Terminal refits on window resize
The system SHALL refit the terminal to fill the browser window whenever the window is resized, in addition to the initial fit on load.

#### Scenario: Window resized
- **WHEN** the user resizes the browser window
- **THEN** the terminal refits to fill the new viewport dimensions

#### Scenario: Window maximized or restored
- **WHEN** the user maximizes or restores the browser window
- **THEN** the terminal refits to fill the resulting viewport dimensions

#### Scenario: Rapid window resizing
- **WHEN** the user resizes the window rapidly
- **THEN** the terminal refits without excessive intermediate refits

### Requirement: No resize control frame is sent or processed
The system SHALL NOT send or process a resize control message over the WebSocket relay. The browser client SHALL NOT emit a JSON `{type:"resize", cols, rows}` frame, and the relay SHALL NOT intercept or route any such frame to the shell or to the user input panel as typed input. The terminal simply does not resize; no resize frame pollutes or misroutes input.

#### Scenario: Client does not send a resize frame
- **WHEN** the browser terminal is resized
- **THEN** the client does not send a JSON resize control frame over the WebSocket

#### Scenario: Relay does not intercept a resize frame
- **WHEN** a message arrives on the WebSocket
- **THEN** the relay writes it to the shell as raw input without treating it as a resize control frame
