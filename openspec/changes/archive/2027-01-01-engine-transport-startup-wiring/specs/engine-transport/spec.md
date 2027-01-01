# Spec Delta

## MODIFIED Requirements

### Requirement: Config-gated transport

The system SHALL expose the engine contract over a WebSocket server only when the `engine` config section enables it. All transport settings (enabled, host, port, allowed origins, session limits, idle timeout) SHALL be modeled in `config.yaml` with a Zod schema — no env-var-only configuration. The application's initialization SHALL start the server when the section enables it, and the application's shutdown sequence SHALL stop it.

#### Scenario: Transport disabled

- **WHEN** the `engine` config section is absent or disabled
- **THEN** no WebSocket server is started and no port is bound

#### Scenario: Transport enabled

- **WHEN** the `engine` config section enables the transport with a host and port
- **THEN** the WebSocket server listens on the configured address

#### Scenario: Transport stopped on shutdown

- **WHEN** the application shuts down after the transport was started
- **THEN** the WebSocket server is stopped and its open connections are terminated

### Requirement: Authentication

The transport SHALL authenticate clients using the project's existing auth modes (jwt, apikey) before accepting commands. Unauthenticated clients SHALL NOT reach the engine. Credentials SHALL be resolved from environment variables at connection time; no new secrets SHALL be introduced.

#### Scenario: Authenticated client

- **WHEN** a client presents valid credentials for the configured auth mode
- **THEN** commands from that client are validated against the contract and routed to the engine

#### Scenario: Unauthenticated client

- **WHEN** a client presents no credentials or invalid ones
- **THEN** the connection is refused and no engine capability is exposed