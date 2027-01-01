# Tasks

## 1. Implement StreamBuffer ring buffer

- [x] Create `src/run/buffer.js` with the StreamBuffer class
- [x] Implement circular array storage with configurable capacity (default 1000)
- [x] Implement `push(event)` with monotonically increasing sequence numbers
- [x] Implement `getEvents(fromSeq)` with gap detection
- [x] Implement `getLatestSeq()`, `getCapacity()`, `getEventCount()`
- [x] Create `tests/unit/run/buffer.test.js` with tests for push, eviction, replay, and gap detection

## 2. Implement RunManager

- [x] Create `src/run/manager.js` with the RunManager class
- [x] Implement `startRun(threadId, input)` — creates run state, spawns background execution
- [x] Implement `getRun(runId)` — returns run state or undefined
- [x] Implement `cancelRun(runId)` — aborts execution, transitions to cancelled
- [x] Implement `listRuns(filter?)` — returns runs with optional status filter
- [x] Implement TTL-based eviction for completed/failed runs
- [x] Create `tests/unit/run/manager.test.js` with tests for lifecycle transitions and eviction

## 3. Implement ReconnectHandler

- [x] Create `src/run/reconnect.js` with token generation and validation
- [x] Implement `generateToken(runId)` using crypto.randomBytes with TTL
- [x] Implement `validateToken(token, runId)` with expiry, scope, and single-use checks
- [x] Implement `computeBackoff(attempt, baseDelay)` with exponential backoff and jitter
- [x] Create `tests/unit/run/reconnect.test.js` with tests for token lifecycle and backoff

## 4. Implement ObserverRegistry

- [x] Create `src/run/observer.js` with the ObserverRegistry class
- [x] Implement `addObserver(runId, observerId, stream)` with buffer replay
- [x] Implement `removeObserver(runId, observerId)`
- [x] Implement `fanOut(runId, event)` — writes to all registered streams
- [x] Implement `getObserverCount(runId)`
- [x] Create `tests/unit/run/observer.test.js` with tests for fan-out and access control

## 5. Create module index

- [x] Create `src/run/index.js` exporting RunManager, StreamBuffer, ReconnectHandler, ObserverRegistry

## 6. Integrate StreamBuffer with consumeStream

- [x] Add `buffer` option to `consumeStream()` in `src/stream/consume.js`
- [x] When buffer is provided, push each streamed event to the buffer with a sequence number
- [x] Ensure existing behavior is unchanged when no buffer is provided

## 7. Add GET /runs/:id/status endpoint

- [x] Add the status endpoint to the Agent Protocol server routes
- [x] Return JSON with runId, status, threadId, createdAt, updatedAt, eventCount, lastSeq
- [x] Return 404 for unknown runs, 403 for unauthorized access, 401 for unauthenticated
- [x] Create `tests/unit/run/status-endpoint.test.js` with endpoint tests

## 8. Verify and lint

- [x] Run existing tests to ensure no regressions
- [x] Run lint to ensure code style compliance
- [x] Verify application starts without errors