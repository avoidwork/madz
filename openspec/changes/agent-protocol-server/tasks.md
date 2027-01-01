# Tasks

## 1. Protocol schemas

- [ ] 1.1 Create `src/agentProtocol/protocol.js` with Zod schemas for run (`/runs/wait`, `/runs/stream`), thread patch, thread state update, store item upsert/search, and SSE event builders (`metadata`, `values`, `messages/partial`, `end`, `error`); verify with `tests/unit/agentProtocol/protocol.test.js` covering valid bodies, invalid bodies, and event framing
- [ ] 1.2 Create `src/agentProtocol/index.js` barrel exporting the module surface; verify `node -e "import('./src/agentProtocol/index.js')"` resolves

## 2. Authentication

- [ ] 2.1 Create `src/agentProtocol/auth.js` with Bearer middleware supporting `MADZ_AGENT_PROTOCOL_API_KEY` (timing-safe compare) and HS256 JWT via `jose` (`MADZ_AGENT_PROTOCOL_JWT_SECRET`), 401 responses without credential leakage, and an unconfigured-auth passthrough with startup warning; verify with `tests/unit/agentProtocol/auth.test.js` covering valid key, invalid key, valid JWT, expired JWT, missing header, and passthrough

## 3. Threads and store

- [ ] 3.1 Create `src/agentProtocol/threads.js` with the thread registry (create/get/patch/delete, generated ids) and the in-memory store (upsert, search by namespace); verify with `tests/unit/agentProtocol/threads.test.js` covering CRUD lifecycle, unknown-thread 404, delete-then-read, and store upsert/search round-trip

## 4. Server

- [ ] 4.1 Create `src/agentProtocol/server.js` with `createAgentProtocolServer({ config, dispatchProvider, threadStore })`: routing for `/runs/wait`, `/runs/stream` (SSE), `/threads*`, `/store/items*`, `/assistants`, `/ok`; auth middleware; JSON content-type enforcement (415); streaming body size cap (413); Zod validation (400); concurrent-run cap (429); same-thread concurrency guard (409); CORS allowlist; 404 JSON for unknown routes; verify with `tests/unit/agentProtocol/server.test.js` covering routing, validation edge cases (400/404/413/415/429/409), and assistants/ok payloads

## 5. CLI mode

- [ ] 5.1 Extend `index.js`: add `serve` to the `--mode` yargs description and dispatch, add `runAgentProtocolServer()` following `runAguiServer()` (config section `agentProtocol` with `enabled`/`host`/`port` defaults `127.0.0.1:8123`, SIGINT/SIGTERM via `runShutdown`, disabled-config exit); verify `parseArgs` accepts `serve` via the existing `tests/unit/cli-args.test.js` conventions (extend it) and `timeout 10 node index.js --mode serve` starts and listens

## 6. Integration verification

- [ ] 6.1 Add `tests/unit/agentProtocol/integration.test.js`: start the server with a stub orchestrator on an ephemeral port, create a thread, run `/runs/wait`, run `/runs/stream`, assert SSE framing and terminal `end` event, read thread state back; verify the test passes with `node --test tests/unit/agentProtocol/`
- [ ] 6.2 Run lint (`npm run lint`) and the scoped test suite; verify both pass with no regressions

## Workflow follow-up

- Archive the change after implementation and audit pass.
- Verify the archived result under `openspec/changes/archive/`.