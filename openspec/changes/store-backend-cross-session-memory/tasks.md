# Tasks

## 1. Config Schema

- [ ] 1.1 Add `AgentMemorySchema` (`enabled`, `namespace` enum `thread|assistant|static`, `storePath`) to `src/config/schemas/agent.js` and wire it into `AgentSchema` as `memory`; export from `src/config/schemas/index.js`. Verify: `node --test tests/unit/config/schemas/agent.test.js` passes with new cases covering defaults, enum acceptance, and rejection of an unknown namespace.
- [ ] 1.2 Add unit tests for the new schema cases (defaults when section absent, each valid namespace, invalid namespace rejected) in `tests/unit/config/schemas/agent.test.js`. Verify: the test file passes.

## 2. Durable File Store

- [ ] 2.1 Implement `FileStore extends BaseStore` in `src/agent/storeBackend.js`: JSON document at `storePath`, atomic write (temp + rename), serialized mutations, absent file = empty store, corrupt file = clear error naming the path, PII redaction of string values via `redactPIIFromObject`, namespace-label validation refusing traversal. Verify: `node --test tests/unit/agent/storeBackend.test.js` passes.
- [ ] 2.2 Add unit tests for `FileStore`: create-on-first-write, reload persistence across instances (cross-session), corrupt-file error, concurrent writes to the same key, traversal label refused, PII redaction applied. Verify: the test file passes.

## 3. Store Backend Factory

- [ ] 3.1 Implement `createStoreBackend({ strategy, store })` in `src/agent/storeBackend.js` returning a deepagents `StoreBackend` with a namespace factory resolving `thread` → `["madz","thread",<thread_id>]`, `assistant` → `["madz","assistant",<assistantId>]`, `static` → `["madz","static"]`, refusing invalid labels. Verify: `node --test tests/unit/agent/storeBackend.test.js` passes.
- [ ] 3.2 Add unit tests for the factory: each strategy produces the expected namespace scope, thread writes are invisible under a different thread scope, static namespace is shared, invalid label refused. Verify: the test file passes.

## 4. Orchestrator Wiring

- [ ] 4.1 Wire the store into `createDeepAgentsOrchestrator()` in `src/agent/deepAgents.js`: when `agent.memory.enabled`, validate `storePath` resolves under the memory directory, construct the `FileStore`, pass it as `createDeepAgent`'s `store`, and add a `/memories/` route on the composite backend mapped to the `StoreBackend`; when disabled, keep the existing `InMemoryStore` + two-route composite path unchanged. Verify: `node --test tests/unit/agent/storeBackend.test.js` and existing agent tests pass; `npm run lint` passes.

## 5. Integration Verification

- [ ] 5.1 Add an integration test writing to the store in one session and reading it back from a second session on the same namespace (`tests/integration/storeBackendPersistence.test.js`). Verify: `node --test tests/integration/storeBackendPersistence.test.js` passes.
- [ ] 5.2 Run the full verification pass: targeted unit + integration tests, `npm run lint`, `npm run coverage`. Verify: all pass and `coverage.txt` regenerates.

## Workflow follow-up

- Archive this change after the PR is open and CI-relevant checks pass.