# engine-transport-startup Specification

## Purpose

Defines the startup and shutdown lifecycle of the engine WebSocket transport: when the application starts the transport server from the `engine` config section, how client authentication is derived from the project's existing auth modes, how bind failures degrade gracefully, and how the transport is stopped during application shutdown.

## Requirements

### Requirement: Startup wiring

The application SHALL start the engine WebSocket transport during initialization when the `engine` config section has `enabled: true`, and SHALL NOT start it when the section is absent or disabled. The transport SHALL be created with the resolved `engine` config section, the engine capability object, and an authenticate callback.

#### Scenario: Transport enabled at startup

- **WHEN** the application initializes with `engine.enabled: true`
- **THEN** the WebSocket server is started and listens on the configured host and port

#### Scenario: Transport disabled at startup

- **WHEN** the application initializes with the `engine` section absent or `engine.enabled: false`
- **THEN** no WebSocket server is created and no port is bound

### Requirement: Startup authentication wiring

The transport's authenticate callback SHALL enforce the project's existing auth modes (jwt, apikey) per the project's auth conventions. Credentials SHALL be resolved from environment variables at connection time; no new secrets SHALL be introduced and no secret SHALL be stored in config.

#### Scenario: Valid credentials accepted

- **WHEN** a client connects presenting credentials valid for the configured auth mode
- **THEN** the connection is accepted and commands are routed to the engine

#### Scenario: Invalid or missing credentials refused

- **WHEN** a client connects with no credentials or credentials invalid for the configured auth mode
- **THEN** the connection is refused and no engine capability is exposed

### Requirement: Graceful bind failure

When the transport server fails to bind (e.g., the port is already in use), the application SHALL log a warning and continue running; the failure SHALL NOT crash or abort application startup.

#### Scenario: Port already in use

- **WHEN** the configured port is already occupied at startup
- **THEN** a warning is logged and the application continues to run without the transport

### Requirement: Startup logging

When the transport is enabled and successfully started, the application SHALL log the bound host and port through the structured logger.

#### Scenario: Server bound

- **WHEN** the transport server starts successfully
- **THEN** the bound host and port are logged via the structured logger (no `console.log`)

### Requirement: Shutdown wiring

The application SHALL stop the engine transport during shutdown so the WebSocket server and all of its open sockets are closed before the process exits.

#### Scenario: Application shutdown

- **WHEN** the application shuts down (signal, chat-mode exit, or TUI exit)
- **THEN** the transport server is stopped and its open connections are terminated
