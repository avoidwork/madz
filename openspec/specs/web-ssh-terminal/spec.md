# web-ssh-terminal Specification

## Purpose

Provides a browser-based SSH terminal relay served from the madz container, letting a user drive the container's shell or Ink TUI from a browser over a WebSocket transport.

## Requirements

### Requirement: Web server serves terminal frontend

The system SHALL serve a static terminal frontend at the web server root, expose a WebSocket endpoint for the terminal relay, serve the sandbox IDE frontend and its associated API routes and WebSocket endpoint, AND — when the corresponding route-family toggles are enabled — mount the AG-UI routes and the Agent Protocol routes on the same server and port.

#### Scenario: Terminal frontend served

- **WHEN** a client requests the web server root
- **THEN** the server responds with the terminal frontend HTML

#### Scenario: WebSocket endpoint available

- **WHEN** a client opens a WebSocket connection to the relay endpoint
- **THEN** the server accepts the upgrade and establishes the relay session

#### Scenario: Sandbox IDE frontend served

- **WHEN** a client requests the sandbox IDE page
- **THEN** the server responds with the sandbox IDE HTML and associated static assets

#### Scenario: Sandbox API routes available

- **WHEN** a client requests a sandbox API endpoint
- **THEN** the server routes the request to the sandbox API handler

#### Scenario: Sandbox WebSocket endpoint available

- **WHEN** a client opens a WebSocket connection to the sandbox events endpoint
- **THEN** the server accepts the upgrade and begins streaming file events

#### Scenario: Folded route families served on the same port

- **WHEN** a client requests an AG-UI or Agent Protocol route with its route-family toggle enabled
- **THEN** the same server handles the request on the same port as the terminal and sandbox routes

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
The system SHALL refit the terminal to fill the browser window whenever the window is resized, in addition to the initial fit on load. The client SHALL propagate the fitted grid to the PTY so the shell and Ink TUI render at the browser's actual dimensions.

#### Scenario: Window resized
- **WHEN** the user resizes the browser window
- **THEN** the terminal refits to fill the new viewport dimensions

#### Scenario: Window maximized or restored
- **WHEN** the user maximizes or restores the browser window
- **THEN** the terminal refits to fill the resulting viewport dimensions

#### Scenario: Rapid window resizing
- **WHEN** the user resizes the window rapidly
- **THEN** the terminal refits without excessive intermediate refits

#### Scenario: PTY matches the fitted grid on connect
- **WHEN** the WebSocket connection opens after the initial fit
- **THEN** the client sends a resize control frame carrying the fitted grid and the relay resizes the PTY to it

### Requirement: Resize control frame is sent and applied to the PTY
The system SHALL send a JSON resize control frame (`{"type":"resize","cols":N,"rows":N}`) over the WebSocket whenever the terminal grid changes, including the transition from the initial fit to the connected state. The relay SHALL intercept resize control frames before piping to the shell, clamp the dimensions to safe PTY bounds, and apply them via the PTY resize call. The relay SHALL NOT write a resize control frame to the shell as raw input.

#### Scenario: Client sends resize frame on connect
- **WHEN** the WebSocket connection opens
- **THEN** the client sends a resize control frame with the currently fitted grid

#### Scenario: Client sends resize frame on grid change
- **WHEN** the terminal grid changes after connect
- **THEN** the client sends a resize control frame with the new grid

#### Scenario: Relay applies a resize frame to the PTY
- **WHEN** a resize control frame arrives on the WebSocket
- **THEN** the relay clamps the dimensions and resizes the PTY without writing the frame to the shell

#### Scenario: Relay ignores a no-op resize
- **WHEN** a resize control frame arrives with dimensions equal to the PTY's current dimensions
- **THEN** the relay does not call the PTY resize and does not write the frame to the shell

#### Scenario: Malformed resize frame falls through
- **WHEN** a message that looks like a resize frame but has invalid dimensions arrives
- **THEN** the relay clamps to safe bounds and resizes the PTY, never writing the frame to the shell
