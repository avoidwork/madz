# Tasks

## 1. Implement StreamBuffer ring buffer

- [ ] Create `src/run/buffer.js` with the StreamBuffer class
- [ ] Implement circular array storage with configurable capacity (default 1000)
- [ ] Implement `push(event)` with monotonically increasing sequence numbers
- [ ] Implement `getEvents(fromSeq)` with gap detection
- [ ] Implement `getLatestSeq()`, `getCapacity()`, `getEventCount()`
- [ ] Create `tests/unit/run/buffer.test.js` with tests for push, eviction, replay, and gap detection

## 2. Implement RunManager

- [ ] Create `src/run/manager.js` with the RunManager class
- [ ] Implement `startRun(threadId, input)` — creates run state, spawns background execution
- [ ] Implement `getRun(runId)` — returns run state or undefined
- [ ] Implement `cancelRun(runId)` — aborts execution, transitions to cancelled
- [ ] Implement `listRuns(filter?)` — returns runs with optional status filter
- [ ] Implement TTL-based eviction for completed/failed runs
- [ ] Create `tests/unit/run/manager.test.js` with tests for lifecycle transitions and eviction

## 3. Implement ReconnectHandler

- [ ] Create `src/run/reconnect.js` with token generation and validation
- [ ] Implement `generateToken(runId)` using crypto.randomBytes with TTL
- [ ] Implement `validateToken(token, runId)` with expiry, scope, and single-use checks
- [ ] Implement `computeBackoff(attempt, baseDelay)` with exponential backoff and jitter
- [ ] Create `tests/unit/run/reconnect.test.js` with tests for token lifecycle and backoff

## 4. Implement ObserverRegistry

- [ ] Create `src/run/observer.js` with the ObserverRegistry class
- [ ] Implement `addObserver(runId, observerId, stream)` with buffer replay
- [ ] Implement `removeObserver(runId, observerId)`
- [ ] Implement `fanOut(runId, event)` — writes to all registered streams
- [ ] Implement `getObserverCount(runId)`
- [ ] Create `tests/unit/run/observer.test.js` with tests for fan-out and access control

## 5. Create module index

- [ ] Create `src/run/index.js` exporting RunManager, StreamBuffer, ReconnectHandler, ObserverRegistry

## 6. Integrate StreamBuffer with consumeStream

- [ ] Add `buffer` option to `consumeStream()` in `src/stream/consume.js`
- [ ] When buffer is provided, push each streamed event to the buffer with a sequence number
- [ ] Ensure existing behavior is unchanged when no buffer is provided

## 7. Add GET /runs/:id/status endpoint

- [ ] Add the status endpoint to the Agent Protocol server routes
- [ ] Return JSON with runId, status, threadId, createdAt, updatedAt, eventCount, lastSeq
- [ ] Return 404 for unknown runs, 403 for unauthorized access, 401 for unauthenticated
- [ ] Create `tests/unit/run/status-endpoint.test.js` with endpoint tests

## 8. Verify and lint

- [ ] Run existing tests to ensure no regressions
- [ ] Run lint to ensure code style compliance
- [ ] Verify application starts without errors