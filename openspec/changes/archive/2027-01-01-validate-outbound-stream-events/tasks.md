# Tasks

## 1. Wire outbound validation

- [x] 1.1 Import `validateStreamEvent` from `./contract.js` in `src/engine/transport.js` and verify the import resolves (no lint error)
- [x] 1.2 In the `streamingCallback`, validate each event with `validateStreamEvent(event)` before `ws.send(JSON.stringify(...))`, preserving the `ws.readyState === ws.OPEN` guard, and verify the transport unit tests pass
- [x] 1.3 On validation failure, log a structured warning via the shared `logger` (with the offending event's `type`) and do not transmit the event, and verify the transport unit tests pass

## 2. Tests

- [x] 2.1 Add a transport test asserting a valid outbound stream event is transmitted unchanged, and verify `tests/unit/engine/transport.test.js` passes
- [x] 2.2 Add a transport test asserting an invalid/unknown outbound stream event is logged and not transmitted, and verify `tests/unit/engine/transport.test.js` passes

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
