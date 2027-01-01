# Proposal

## Why

Agent runs are currently coupled to client connections — if a client disconnects mid-stream, the run's events are lost and the client must restart from scratch. This creates a poor user experience on unreliable networks and prevents multiple clients from observing the same run. Server-side run continuation with event buffering and reconnection replay solves this by decoupling execution from connection lifecycle.

## What Changes

- Add a `RunManager` that executes runs as background tasks independent of client connections
- Add a `StreamBuffer` ring buffer that captures stream events during disconnection (configurable capacity, default 1000)
- Add reconnection replay: on reconnect, replay buffered events from the last acknowledged sequence number
- Add automatic reconnection with exponential backoff (5 attempts default, configurable)
- Add multi-client observation: multiple clients can join the same run as read-only observers
- Add `GET /runs/:id/status` endpoint for polling run state without streaming
- Add short-lived, run-scoped reconnection tokens with ownership validation

## Non-goals

- Changing the LangGraph agent execution logic itself
- Persisting stream buffers to disk (buffers are in-memory only; checkpointer handles durable state)
- Implementing the Agent Protocol HTTP layer (provided by issue #2874)
- Write operations from observers (observers are read-only)

## Capabilities

### New Capabilities

- `run-manager`: Background run lifecycle management — start, track, complete, fail, cancel runs independent of client connections
- `stream-buffer`: Ring buffer for capturing and replaying stream events during disconnection with sequence-numbered events
- `run-reconnection`: Reconnection protocol with token validation, exponential backoff, and event replay from last acknowledged position
- `run-observer`: Multi-client read-only observation of active runs with event fan-out

### Modified Capabilities

- `agent-protocol-server`: Add `GET /runs/:id/status` endpoint for polling run state

## Impact

- **New module:** `src/run/` — RunManager, StreamBuffer, reconnection logic, observer registry
- **Modified:** `src/stream/consume.js` — integrate buffer capture between stream producer and consumer
- **Modified:** Agent Protocol server routes — add status endpoint
- **Dependencies:** No new packages; uses existing LangGraph checkpointer for state persistence
- **API:** New `GET /runs/:id/status` endpoint; new reconnection and observer WebSocket/SSE protocols