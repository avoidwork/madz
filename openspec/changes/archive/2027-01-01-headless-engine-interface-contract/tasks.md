# Tasks

## 1. Engine extraction

- [x] 1.1 Create `src/engine/index.js` with a `createEngine()` factory that owns the bootstrap bindings and turn lifecycle currently in `index.js` (doBootstrap, runAgent, callProvider, resumeProvider, switchProvider, compactContext, getContextMessages, resetThreadState, shutdown) and returns the capability object (dispatch, resume, abort, switchProvider, compactContext, getContextMessages, resetThreadState, listSessions, shutdown). Verify: `tests/unit/engine/index.test.js` boots the engine headless and asserts the full capability surface exists.
- [x] 1.2 Slim `index.js` to CLI parsing, mode selection, and Ink rendering; keep compatibility re-exports for live bindings consumed by tests (`config`, `sessionState`, `registry`, etc.). Verify: `npm run test` passes with existing index/TUI tests unchanged.
- [x] 1.3 Add JSDoc (`@param`/`@returns`) to all public engine functions and ensure no console.log or silent catches. Verify: `npm run lint` passes.

## 2. Interface contract

- [x] 2.1 Create `src/engine/contract.js` with Zod schemas for frontend commands (send, resume, abort, switchProvider, listSessions, getContext) and the canonical stream event schema derived from `src/stream/consume.js` output. Verify: `tests/unit/engine/contract.test.js` covers accept/reject for every command schema and every event type.
- [x] 2.2 Wire fail-closed command validation into the engine's dispatch/resume/abort entry points. Verify: unit test asserts an invalid command is rejected before reaching engine internals.

## 3. TUI rewiring

- [x] 3.1 Change `runInteractive()` in `index.js` to build the engine and pass a contract-shaped client into `src/tui/app.js`; expose the TUI's current internals access (checkpointer, gcManager, model/systemPrompt/contextLength) explicitly through the contract. Verify: existing TUI tests pass; `madz --mode interactive` starts and renders identically.

## 4. WebSocket transport

- [x] 4.1 Add the `engine` config section to `config.yaml` (enabled default false, host, port, allowedOrigins, maxSessions, idleTimeoutMs) and a Zod schema in `src/config/schemas/engine.js` wired into ConfigSchema. Verify: `tests/unit/config/engine.test.js` validates defaults and rejects malformed sections.
- [x] 4.2 Create `src/engine/transport.js`: WebSocket server using the existing `ws` dependency, origin allowlist check, authentication via existing auth modes, contract-validated command routing, and canonical event streaming back to the client. Verify: `tests/unit/engine/transport.test.js` covers origin rejection, auth rejection, and command routing.
- [ ] 4.3 Add an integration test driving a full turn (including a clarify interrupt and resume) through the transport. Verify: `tests/integration/engine.test.js` asserts the streamed event sequence matches the in-process sequence.

## 5. Integration verification

- [x] 5.1 Run the full suite, lint, and coverage; confirm the TUI behaves identically and the headless transport serves a full turn. Verify: `npm run test`, `npm run lint`, and `npm run coverage` all pass.

## Workflow follow-up

- [x] Archive the OpenSpec change after implementation and audit pass.
- [ ] Update `docs/OVERVIEW.md` and `docs/FEATURES.md` with the engine/interface architecture.