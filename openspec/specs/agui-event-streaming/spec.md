# agui-event-streaming

## Purpose

Exposes madz agent runs to AG-UI-compatible frontends as a typed event stream: lifecycle, text, tool-call, and state events mapped from the agent's internal stream, delivered over an HTTP/SSE endpoint with CORS and rate-limit enforcement.

## Requirements

### Requirement: Typed event mapping

The system SHALL translate the agent's internal stream events into AG-UI event types: run lifecycle (RUN_STARTED, RUN_FINISHED, RUN_ERROR), text message events (TEXT_MESSAGE_START, TEXT_MESSAGE_CONTENT, TEXT_MESSAGE_END), tool call events (TOOL_CALL_START, TOOL_CALL_ARGS, TOOL_CALL_END), and step events (STEP_STARTED, STEP_FINISHED).

#### Scenario: Simple text response

- **WHEN** an agent run produces a text response
- **THEN** the stream emits RUN_STARTED, then TEXT_MESSAGE_START, one or more TEXT_MESSAGE_CONTENT events, TEXT_MESSAGE_END, then RUN_FINISHED, in that order

#### Scenario: Tool call

- **WHEN** an agent run invokes a tool
- **THEN** the stream emits TOOL_CALL_START, one or more TOOL_CALL_ARGS events, and TOOL_CALL_END for that tool call

#### Scenario: Run failure

- **WHEN** an agent run terminates with an error
- **THEN** the stream emits RUN_ERROR with the error information and closes

### Requirement: Subagent event attribution

The system SHALL preserve subagent identity on events originating from subagent-scoped stream namespaces, so clients can attribute events to the correct subagent.

#### Scenario: Subagent-scoped event

- **WHEN** a stream event originates from a subagent namespace
- **THEN** the mapped AG-UI event carries the subagent id and type as metadata

### Requirement: State snapshot and delta

The system SHALL emit a STATE_SNAPSHOT event once at run start carrying the current custom state (e.g. todos, subagent status), and SHALL emit STATE_DELTA events with JSON Patch operations for subsequent state changes.

#### Scenario: Initial state

- **WHEN** a run starts and custom state exists
- **THEN** a STATE_SNAPSHOT event is emitted before any content events

#### Scenario: State change mid-run

- **WHEN** custom state changes during a run
- **THEN** a STATE_DELTA event with JSON Patch operations is emitted

### Requirement: Interrupt handling

The system SHALL map agent interrupts to a terminal event sequence that does not leave the client hanging: the stream SHALL emit an event carrying the interrupt payload followed by RUN_FINISHED.

#### Scenario: Agent interrupts mid-run

- **WHEN** the agent raises an interrupt requiring user input
- **THEN** the stream emits an interrupt event with the interrupt payload, then RUN_FINISHED, then closes

### Requirement: HTTP/SSE endpoint

The system SHALL serve the AG-UI event stream over HTTP using Server-Sent Events as routes on the consolidated woodland-based web server (the same server that serves the SSH terminal relay and sandbox IDE), accepting a run request and streaming mapped events until the run completes. No standalone AG-UI listener on a separate port SHALL exist.

#### Scenario: Client connects

- **WHEN** a client opens a run request against the endpoint on the consolidated server's port
- **THEN** the server responds with an SSE stream of AG-UI events for that run

#### Scenario: No standalone port

- **WHEN** the server starts with the AG-UI route family enabled
- **THEN** no separate AG-UI port is opened; the endpoint is reachable on the consolidated server's host and port

### Requirement: CORS allowlist

The endpoint SHALL enforce a CORS allowlist from configuration, including OPTIONS preflight requests, and SHALL reject requests from origins not on the allowlist.

#### Scenario: Allowed origin

- **WHEN** a request arrives with an Origin header on the configured allowlist
- **THEN** the response includes the matching CORS headers

#### Scenario: Disallowed origin

- **WHEN** a request arrives with an Origin header not on the allowlist
- **THEN** the server rejects the request without starting an agent run

### Requirement: Connection rate limiting

The endpoint SHALL limit concurrent connections per client and reject excess connections.

#### Scenario: Excess connections

- **WHEN** a client exceeds the configured maximum concurrent connections
- **THEN** the server rejects the new connection without starting an agent run

### Requirement: Configuration-gated enablement

The AG-UI endpoint SHALL be controlled by configuration nested under the `webRelay` config section (`webRelay.agui`: enablement flag, CORS allowlist, connection limits) and SHALL be disabled by default. Host and port are not AG-UI options — the endpoint uses the consolidated server's `webRelay.host` and `webRelay.port`.

#### Scenario: Disabled by default

- **WHEN** the configuration does not enable the AG-UI route family
- **THEN** `/agui` paths are not handled by the AG-UI route family and no AG-UI stream is served

#### Scenario: Enabled via configuration

- **WHEN** the configuration enables `webRelay.agui.enabled` and the web relay is running
- **THEN** the AG-UI endpoint is served on the consolidated server's host and port
