# Tasks

## 1. Implementation

- [ ] 1.1 Modify the `ws.on("close")` handler in `src/engine/transport.js` to invoke `engine.abort()` alongside the existing `clearTimeout(idleTimer)` and `connections -= 1`, and verify the transport unit test for abort-on-close passes
- [ ] 1.2 Add a unit test in `tests/unit/engine/` verifying that a transport connection drop mid-turn invokes `engine.abort()`, and verify the test passes

## 2. Verification

- [ ] 2.1 Run the transport unit tests and verify they pass
- [ ] 2.2 Run `npm run lint` and verify no lint or format errors
