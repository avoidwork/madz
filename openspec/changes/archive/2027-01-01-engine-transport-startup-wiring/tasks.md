# Tasks

## 1. Transport authentication module

- [x] 1.1 Create `src/engine/transportAuth.js` exporting `createTransportAuthenticate()` — an async `(headers) => boolean` that enforces apikey auth via `AUTH_API_KEY` (constant-time comparison, `Bearer` scheme) when set, and accepts in dev mode (`none`) otherwise. JSDoc on the public function. Verify: `node --test tests/unit/engine/transportAuth.test.js` passes (apikey set + valid/invalid/missing header; unset env accepts).
- [x] 1.2 Add unit tests `tests/unit/engine/transportAuth.test.js` covering: valid bearer accepted, invalid bearer refused, missing header refused when `AUTH_API_KEY` set, accept when unset. Verify: tests pass via `node --test`.

## 2. Startup wiring in index.js

- [x] 2.1 Add exported `startEngineTransport({ config, engine })` helper in `index.js`: when `config.engine?.enabled`, create the transport via `createEngineTransport({ engineConfig: config.engine, engine, authenticate })`, `await start()`, log bound host/port via the structured logger, and return the handle; on start failure (e.g., EADDRINUSE) log a warning and return null without throwing. Verify: `node --test tests/unit/engine/transport-startup.test.js` passes (started when enabled, not started when disabled, null on bind failure).
- [x] 2.2 Call `startEngineTransport` in `initApp()` after `createEngine()`, storing the handle in a module-level variable; add `transport.stop()` to the `runShutdown()` sequence before `engine.shutdown()` with a caught-and-logged stop error. Verify: code inspection + startup test covers the helper; app start check (Step 8 of the pipeline) confirms no crash.

## 3. Integration verification

- [x] 3.1 Run the scoped unit tests (`tests/unit/engine/transport.test.js`, `tests/unit/engine/transportAuth.test.js`, `tests/unit/engine/transport-startup.test.js`), `npm run lint`, and `npm run coverage`; confirm all pass and coverage.txt regenerates. Verify: exit code 0 for each command.

## Workflow follow-up

- Archive this change via the openspec-archive-change workflow after implementation and audit pass.