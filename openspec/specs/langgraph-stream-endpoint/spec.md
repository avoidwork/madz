# langgraph-stream-endpoint Specification

## Purpose

Exposes madz agent runs to `@langchain/react` `useStream` clients as a
LangGraph-protocol SSE stream channel: typed stream parts for messages,
subagent discovery snapshots, custom state projections, and monotonic event
ids for reconnection, delivered over an HTTP endpoint with CORS and
rate-limit enforcement.

## Requirements

### Requirement: LangGraph-protocol stream endpoint

The system SHALL expose a `POST /agui/stream` endpoint as a route on the consolidated woodland-based web server (the same server that serves the SSH terminal relay, sandbox IDE, and AG-UI endpoint) that accepts a JSON body with a `message` (or a `resume` payload) and streams LangGraph-protocol events over Server-Sent Events until the run completes. No standalone listener on a separate port SHALL exist.

#### Scenario: Successful run

- **WHEN** a client POSTs a valid `message` body to `/agui/stream` on the consolidated server's port
- **THEN** the response is an SSE stream that emits a `metadata` event first,
  then content events, then an `end` event, then closes

#### Scenario: Missing input

- **WHEN** a client POSTs a body with neither `message` nor `resume`
- **THEN** the server responds 400 with a JSON error and does not open a stream

#### Scenario: Run failure

- **WHEN** the agent run terminates with an error
- **THEN** the stream emits an `error` event carrying the error information
  and closes

### Requirement: Stream event mapping

The system SHALL translate the agent's internal stream events into
LangGraph-protocol stream parts: text deltas as `messages` parts, subagent
and interrupt events as `custom` parts, and unknown event types as `custom`
parts without failing the stream.

#### Scenario: Text response

- **WHEN** an agent run produces text output
- **THEN** the stream emits `messages` parts carrying the text deltas in order

#### Scenario: Unknown event type

- **WHEN** an internal stream event of an unrecognized type is received
- **THEN** the stream emits it as a `custom` part and the run continues

### Requirement: Subagent discovery snapshot

The system SHALL maintain a subagent discovery snapshot (id, subagent type,
description, status) from subagent-scoped stream events and emit it as
`custom` events named `subagents`, so clients can render subagent state
without parsing raw events.

#### Scenario: Subagent starts

- **WHEN** a subagent-scoped event arrives for a previously unseen subagent
- **THEN** the snapshot gains an entry with that subagent's id, type, and
  description, and a `subagents` custom event is emitted

#### Scenario: Subagent completes

- **WHEN** a subagent completion event arrives
- **THEN** the snapshot entry's status becomes completed and a `subagents`
  custom event carrying the updated snapshot is emitted

### Requirement: Custom state projections

The system SHALL emit the agent's custom state (e.g. todos, subagent status)
as `values` events at run start and `updates` events with JSON Patch
operations when the state changes mid-run.

#### Scenario: Initial state

- **WHEN** a run starts and custom state exists
- **THEN** a `values` event carrying the state is emitted before content events

#### Scenario: State change mid-run

- **WHEN** custom state changes during a run
- **THEN** an `updates` event with JSON Patch operations is emitted

### Requirement: Reconnection-safe event ids

The system SHALL assign each SSE event a monotonically increasing numeric id
so SDK clients can detect gaps and resume after a dropped connection.

#### Scenario: Event sequence

- **WHEN** a stream emits multiple events
- **THEN** each event carries an `id` field and the ids increase by one per
  event within the stream

### Requirement: Stream channel configuration gate

The system SHALL allow the LangGraph stream channel to be disabled independently of the AG-UI endpoint via a `streamEnabled` configuration field nested under the `webRelay.agui` config sub-section that defaults to enabled.

#### Scenario: Channel disabled

- **WHEN** `webRelay.agui.streamEnabled` is false and a client POSTs to `/agui/stream`
- **THEN** the server responds 404

#### Scenario: Default configuration

- **WHEN** no `streamEnabled` value is configured
- **THEN** the channel is enabled

### Requirement: Connection and CORS enforcement

The `/agui/stream` endpoint SHALL enforce the same CORS origin allowlist and
maximum-connection rate limit as the existing AG-UI endpoint, and SHALL
release its connection slot when the client disconnects.

#### Scenario: Rate limit reached

- **WHEN** the maximum number of active stream connections is already open
  and a client POSTs to `/agui/stream`
- **THEN** the server responds 429 with a JSON error

#### Scenario: Client disconnects mid-stream

- **WHEN** a client disconnects while a stream is open
- **THEN** the connection counter is decremented and no further events are
  written to the closed response
