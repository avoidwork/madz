# agent-protocol-server Specification

## Purpose

Exposes the madz orchestrator to remote clients over a self-hosted Agent Protocol (LangGraph Platform-compatible) HTTP surface: run execution (blocking and SSE-streaming), assistants discovery, request validation, CORS, rate limiting, and a `serve` CLI mode — mounted as routes on the consolidated woodland-based web server.

## MODIFIED Requirements

### Requirement: Serve CLI mode

The system SHALL provide a `serve` CLI mode (`madz --mode serve`) that boots the full agent stack and starts the consolidated woodland-based web server (serving the terminal, sandbox, AG-UI, and Agent Protocol routes on one port), shutting down cleanly on SIGINT/SIGTERM. No standalone Agent Protocol listener on a separate port SHALL exist.

#### Scenario: Start in serve mode

- **WHEN** madz is started with `--mode serve` and the `webRelay` config section is enabled
- **THEN** the consolidated server listens on the configured `webRelay.host` and `webRelay.port` and the process stays alive until signalled

#### Scenario: Disabled configuration

- **WHEN** madz is started with `--mode serve` and `webRelay.enabled` is false
- **THEN** the process logs a clear message and exits without listening

#### Scenario: Agent Protocol routes gated

- **WHEN** the consolidated server runs with `webRelay.agentProtocol.enabled` false
- **THEN** the Agent Protocol routes are not served and requests to those paths fall through to the remaining handlers

### Requirement: Run execution endpoint

The system SHALL accept `POST /runs/wait` as a route on the consolidated woodland-based web server with a JSON body containing `assistant_id` and `input`, execute the agent on the given thread, and return the final run state as JSON.

#### Scenario: Successful blocking run

- **WHEN** a client posts a valid run request to `/runs/wait` on the consolidated server's port
- **THEN** the server executes the agent and responds 200 with the final run state including `run_id` and `thread_id`

#### Scenario: Invalid run body

- **WHEN** a client posts a run request whose body fails schema validation
- **THEN** the server responds 400 with a field-level validation message and does not execute the agent

### Requirement: Streaming run endpoint

The system SHALL accept `POST /runs/stream` on the consolidated server and deliver run events as Server-Sent Events (`text/event-stream`), emitting a `metadata` event first, then value/message events, and a terminal `end` event.

#### Scenario: Successful streaming run

- **WHEN** a client posts a valid run request to `/runs/stream` on the consolidated server's port
- **THEN** the server responds 200 with `Content-Type: text/event-stream` and emits `metadata`, content events, then `end`, each framed as `data: {...}\n\n`

#### Scenario: Run failure during streaming

- **WHEN** the agent raises an error mid-run
- **THEN** the server emits an `error` event carrying the error message and closes the stream

### Requirement: Liveness endpoint

The system SHALL expose `GET /ok` as a route on the consolidated server returning a liveness payload without requiring authentication.

#### Scenario: Health check

- **WHEN** a client requests `GET /ok` on the consolidated server's port
- **THEN** the server responds 200 with a JSON status payload