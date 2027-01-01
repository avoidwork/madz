# web-ssh-terminal Specification

## Purpose

Provides a browser-based SSH terminal relay served from the madz container, letting a user drive the container's shell or Ink TUI from a browser over a WebSocket transport, as part of the consolidated woodland-based web server.

## MODIFIED Requirements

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