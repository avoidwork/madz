# Spec Delta

## MODIFIED Requirements

### Requirement: Web server serves terminal frontend
The system SHALL serve a static terminal frontend at the web server root, and SHALL expose a WebSocket endpoint for the terminal relay. The browser client SHALL select the WebSocket protocol from the page protocol: `wss://` when the page is served over https, `ws://` otherwise.

#### Scenario: Terminal frontend served
- **WHEN** a client requests the web server root
- **THEN** the server responds with the terminal frontend HTML

#### Scenario: WebSocket endpoint available
- **WHEN** a client opens a WebSocket connection to the relay endpoint
- **THEN** the server accepts the upgrade and establishes the relay session

#### Scenario: Client on an https page
- **WHEN** the terminal frontend is served over https
- **THEN** the client connects to the relay using `wss://`

#### Scenario: Client on an http page
- **WHEN** the terminal frontend is served over plain http
- **THEN** the client connects to the relay using `ws://`