# Spec Delta

## MODIFIED Requirements

### Requirement: Web server serves terminal frontend
The system SHALL serve a static terminal frontend at the web server root, expose a WebSocket endpoint for the terminal relay, AND serve the sandbox IDE frontend and its associated API routes and WebSocket endpoint.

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