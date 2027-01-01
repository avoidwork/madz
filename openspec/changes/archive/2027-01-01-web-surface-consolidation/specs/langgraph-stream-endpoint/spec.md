# langgraph-stream-endpoint Specification

## Purpose

Exposes madz agent runs to `@langchain/react` `useStream` clients as a LangGraph-protocol SSE stream channel: typed stream parts for messages, subagent discovery snapshots, custom state projections, and monotonic event ids for reconnection, delivered over an HTTP endpoint with CORS and rate-limit enforcement.

## MODIFIED Requirements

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

### Requirement: Stream channel configuration gate

The system SHALL allow the LangGraph stream channel to be disabled independently of the AG-UI endpoint via a `streamEnabled` configuration field nested under the `webRelay.agui` config sub-section that defaults to enabled.

#### Scenario: Channel disabled

- **WHEN** `webRelay.agui.streamEnabled` is false and a client POSTs to `/agui/stream`
- **THEN** the server responds 404

#### Scenario: Default configuration

- **WHEN** no `streamEnabled` value is configured
- **THEN** the channel is enabled