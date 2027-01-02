# engine-transport Specification

## Purpose

Defines the WebSocket transport adapter that exposes the engine's interface contract to remote frontends (web UI, native desktop app), with config-gated enablement, origin allowlisting, and authentication.

## Requirements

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

### Requirement: Origin allowlisting

The transport SHALL reject connections whose Origin header is not in the configured allowlist.

#### Scenario: Allowed origin

- **WHEN** a browser client connects with an allowlisted Origin
- **THEN** the connection is accepted

#### Scenario: Disallowed origin

- **WHEN** a client connects with an Origin outside the allowlist
- **THEN** the connection is refused before any command processing

### Requirement: Authentication

The transport SHALL authenticate clients using the project's existing auth modes (jwt, apikey) before accepting commands. Unauthenticated clients SHALL NOT reach the engine. Credentials SHALL be resolved from environment variables at connection time; no new secrets SHALL be introduced. When JWT auth is configured, the transport SHALL verify the presented Bearer token against a JWKS endpoint and SHALL enforce the audience and issuer claims.

#### Scenario: Authenticated client

- **WHEN** a client presents valid credentials for the configured auth mode
- **THEN** commands from that client are validated against the contract and routed to the engine

#### Scenario: Unauthenticated client

- **WHEN** a client presents no credentials or invalid ones
- **THEN** the connection is refused and no engine capability is exposed

#### Scenario: Valid JWT accepted

- **WHEN** a client presents a Bearer token whose signature verifies against the configured JWKS endpoint and whose audience and issuer claims match the configured values
- **THEN** the connection is accepted and commands are routed to the engine

#### Scenario: JWT with mismatched audience rejected

- **WHEN** a client presents a Bearer token whose signature verifies but whose audience claim does not match the configured audience
- **THEN** the connection is refused and no engine capability is exposed

#### Scenario: JWT with mismatched issuer rejected

- **WHEN** a client presents a Bearer token whose signature verifies but whose issuer claim does not match the configured issuer
- **THEN** the connection is refused and no engine capability is exposed

#### Scenario: JWT with invalid signature rejected

- **WHEN** a client presents a Bearer token whose signature does not verify against the configured JWKS endpoint
- **THEN** the connection is refused and no engine capability is exposed

### Requirement: Command routing and streaming

The transport SHALL route validated commands to the engine and stream canonical events back to the connected client, supporting interrupt/resume and abort across the boundary. The `abort` command SHALL be routed to the engine's real abort capability — interrupting the in-flight turn — and SHALL NOT perform baseline restoration itself. The transport SHALL report in its result frame whether a turn was actually interrupted. When a client connection drops mid-turn, the transport SHALL invoke the engine's abort capability so the in-flight turn is interrupted and the thread remains consistent for reconnection. Every outbound stream event SHALL be validated against the canonical event schema before transmission, and an event that fails validation SHALL be logged and handled per the schema's fallback rule rather than silently transmitted.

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

#### Scenario: Valid stream event

- **WHEN** the engine emits a stream event conforming to the canonical schema
- **THEN** the transport validates it and transmits it to the connected client

#### Scenario: Unknown stream event type

- **WHEN** the engine emits a stream event that fails validation against the canonical schema
- **THEN** the transport logs the event and handles it per the schema's fallback rule rather than silently transmitting it
