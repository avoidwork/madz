# web-surface-consolidation Specification

## Purpose

Defines the single woodland-based web server that consolidates all of madz's web concerns — the SSH terminal relay, the sandbox IDE UI, the AG-UI event stream routes, and the Agent Protocol routes — onto one port with one lifecycle and one enable-flag path.

## Requirements

### Requirement: Single server, single port

The system SHALL serve the SSH terminal relay, the sandbox IDE UI, the AG-UI routes, and the Agent Protocol routes from ONE HTTP server on ONE port, configured by the `webRelay` config section (`webRelay.host`, `webRelay.port`). No standalone AG-UI (port 3001) or Agent Protocol (port 8123) listeners SHALL exist.

#### Scenario: All route families on one port

- **WHEN** the consolidated server is running with all route families enabled
- **THEN** a client can reach the terminal frontend, the sandbox IDE, `POST /agui`, and `POST /runs/wait` on the same host and port

#### Scenario: No separate ports

- **WHEN** the server starts
- **THEN** it does not open any additional listening ports for AG-UI or Agent Protocol

### Requirement: Consolidated server runs in the agent process

The consolidated server with agent-engine routes SHALL run inside the agent process, where the orchestrator dependencies (dispatch, resume, state, checkpointer) are available. The standalone relay entry point SHALL remain available as a thin launcher that starts the terminal and sandbox routes only, without bootstrapping the agent engine.

#### Scenario: Agent process serves all routes

- **WHEN** madz starts in a server mode with the web relay enabled and agent routes toggled on
- **THEN** the agent process serves the terminal, sandbox, AG-UI, and Agent Protocol routes on one port

#### Scenario: Standalone launcher keeps sandbox UI working

- **WHEN** the standalone relay launcher is started
- **THEN** the terminal and sandbox IDE routes are served and the sandbox UI functions, with no agent-engine bootstrap

### Requirement: Route-level toggles

The AG-UI and Agent Protocol route families SHALL each be gated by their own enable flag nested under the `webRelay` config section (`webRelay.agui.enabled`, `webRelay.agentProtocol.enabled`), both defaulting to false, with `webRelay.enabled` as the master switch for the server itself.

#### Scenario: Route family disabled

- **WHEN** `webRelay.agui.enabled` is false
- **THEN** requests to `/agui` paths are not handled by the AG-UI route family and fall through to the remaining handlers

#### Scenario: Master switch off

- **WHEN** `webRelay.enabled` is false
- **THEN** no web server is started and no route family is reachable

### Requirement: Security preserved across the fold

The consolidation SHALL preserve all existing security controls: Agent Protocol API keys and JWT secret are modeled in config under `webRelay.agentProtocol.auth` (with `${VAR}` env interpolation for secrets) and use timing-safe key comparison; per-user thread ownership and namespace scoping are enforced; woodland's built-in security applies to all routes; the sandbox UI origin checks and path validation are unchanged; and CORS allowlists are enforced for both folded route families.

#### Scenario: Agent Protocol auth still enforced

- **WHEN** a client calls an authenticated Agent Protocol route without valid credentials
- **THEN** the server responds 401 and no agent run starts

#### Scenario: Sandbox origin check unchanged

- **WHEN** a WebSocket upgrade arrives with an Origin not in the allowed origins list
- **THEN** the server rejects the upgrade with 403

### Requirement: Unified configuration

The AG-UI and Agent Protocol configuration SHALL live nested under the `webRelay` config section. The top-level `agui` config section and the top-level `agentProtocol` config block SHALL NOT exist. Host and port options SHALL NOT be duplicated per route family — the one server uses the `webRelay` host and port.

#### Scenario: Config validation

- **WHEN** the configuration is loaded and validated
- **THEN** the `webRelay` section carries the nested `agui` and `agentProtocol` sub-sections and validation passes

#### Scenario: Credentials never in config

- **WHEN** the configuration files are inspected
- **THEN** no Agent Protocol credentials appear; they come only from environment variables
