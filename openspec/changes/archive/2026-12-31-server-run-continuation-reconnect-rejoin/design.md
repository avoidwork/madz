# Design

## Overview

This change introduces a `src/run/` module that decouples agent run execution from client connections. The design centers on four components: RunManager (lifecycle), StreamBuffer (event capture), ReconnectHandler (protocol), and ObserverRegistry (fan-out).

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                  Agent Protocol Server               │
│  GET /runs/:id/status  │  WS/SSE stream endpoints   │
└──────────┬──────────────────────┬───────────────────┘
           │                      │
           ▼                      ▼
┌──────────────────┐    ┌─────────────────────┐
│   RunManager     │    │  ObserverRegistry   │
│  (lifecycle)     │    │  (fan-out)          │
│                  │    │                     │
│ Map<runId,State> │───▶│ Set<WritableStream> │
└────────┬─────────┘    └─────────────────────┘
         │
         ▼
┌──────────────────┐
│  StreamBuffer    │
│  (ring buffer)   │
│                  │
│ events[] + seq   │
└──────────────────┘
         │
         ▼
┌──────────────────┐
│  LangGraph Agent │
│  (checkpointer)  │
└──────────────────┘
```

## Component Design

### RunManager (`src/run/manager.js`)

- Maintains `Map<runId, RunState>` where RunState = `{ runId, threadId, status, createdAt, updatedAt, buffer, observers, reconnectToken }`
- `startRun(threadId, input)` — creates run, spawns async execution, returns runId
- `getRun(runId)` — returns RunState or undefined
- `cancelRun(runId)` — sets abort signal, transitions to cancelled
- `listRuns(filter?)` — returns runs matching optional status filter
- Eviction: completed/failed runs are retained for a configurable TTL (default 1 hour) then evicted

### StreamBuffer (`src/run/buffer.js`)

- Fixed-size ring buffer using a circular array
- Properties: `capacity` (default 1000), `#events` (circular array), `#head`, `#tail`, `#latestSeq`
- `push(event)` — assigns next seq, stores event, evicts oldest if full
- `getEvents(fromSeq)` — returns all events with seq > fromSeq (or gap marker if fromSeq < oldest)
- `getLatestSeq()` — returns the most recent sequence number
- `getCapacity()` — returns the buffer capacity
- `getEventCount()` — returns current number of buffered events

### ReconnectHandler (`src/run/reconnect.js`)

- `generateToken(runId)` — creates a crypto.randomBytes token with TTL and run scope
- `validateToken(token, runId)` — checks expiry, scope, and single-use
- `computeBackoff(attempt, baseDelay)` — returns `baseDelay * 2^attempt + jitter`
- Token storage: `Map<tokenHash, { runId, expiresAt, used }>`

### ObserverRegistry (`src/run/observer.js`)

- Per-run `Set<observerId>` tracking connected observers
- `addObserver(runId, observerId, stream)` — registers and replays buffer
- `removeObserver(runId, observerId)` — unregisters
- `fanOut(runId, event)` — writes event to all registered streams
- `getObserverCount(runId)` — returns count

## Integration Points

### Stream Producer Integration

The buffer sits between the LangGraph agent stream and the client callback. In `consumeStream()`, a new option `buffer` accepts a StreamBuffer instance. When provided, each event emitted via `streamingCallback` is also pushed to the buffer with a sequence number.

### HTTP Endpoint

`GET /runs/:id/status` reads directly from RunManager's in-memory state. No database query. Response schema:

```json
{
  "runId": "uuid",
  "status": "running|completed|failed|cancelled|pending",
  "threadId": "thread-uuid",
  "createdAt": "ISO 8601",
  "updatedAt": "ISO 8601",
  "eventCount": 42,
  "lastSeq": 42
}
```

## Security Considerations

- Reconnection tokens use `crypto.randomBytes(32)` for entropy
- Tokens are hashed before storage (SHA-256) to prevent leakage from memory dumps
- Token validation checks: expiry, run scope match, single-use flag
- Observer join requires the same authentication as the initial run creation
- Run ownership is validated on every access (status, replay, observer join)

## Trade-offs

- **In-memory buffers:** Not persisted across restarts. Acceptable because the checkpointer handles durable state; buffers only bridge brief disconnections.
- **No backpressure:** Fan-out writes to all streams without flow control. Acceptable for expected observer counts (< 10 per run).
- **Single-process:** RunManager is per-process. Multi-process deployment would need a shared store (out of scope).