# agui-event-streaming Specification

## Purpose

Exposes madz agent runs to AG-UI-compatible frontends as a typed event stream: lifecycle, text, tool-call, and state events mapped from the agent's internal stream, delivered over an HTTP/SSE endpoint with CORS and rate-limit enforcement.

## MODIFIED Requirements

### Requirement: HTTP/SSE endpoint

The system SHALL serve the AG-UI event stream over HTTP using Server-Sent Events as routes on the consolidated woodland-based web server (the same server that serves the SSH terminal relay and sandbox IDE), accepting a run request and streaming mapped events until the run completes. No standalone AG-UI listener on a separate port SHALL exist.

#### Scenario: Client connects

- **WHEN** a client opens a run request against the endpoint on the consolidated server's port
- **THEN** the server responds with an SSE stream of AG-UI events for that run

#### Scenario: No standalone port

- **WHEN** the server starts with the AG-UI route family enabled
- **THEN** no separate AG-UI port is opened; the endpoint is reachable on the consolidated server's host and port

### Requirement: Configuration-gated enablement

The AG-UI endpoint SHALL be controlled by configuration nested under the `webRelay` config section (`webRelay.agui`: enablement flag, CORS allowlist, connection limits) and SHALL be disabled by default. Host and port are not AG-UI options — the endpoint uses the consolidated server's `webRelay.host` and `webRelay.port`.

#### Scenario: Disabled by default

- **WHEN** the configuration does not enable the AG-UI route family
- **THEN** `/agui` paths are not handled by the AG-UI route family and no AG-UI stream is served

#### Scenario: Enabled via configuration

- **WHEN** the configuration enables `webRelay.agui.enabled` and the web relay is running
- **THEN** the AG-UI endpoint is served on the consolidated server's host and port