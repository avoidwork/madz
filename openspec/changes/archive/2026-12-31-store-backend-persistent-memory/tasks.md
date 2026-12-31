# Tasks

## 1. Configuration Schema

- [x] 1.1 Add `AgentMemorySchema` (`enabled` boolean default true, `namespace` enum `thread|assistant|static` default `thread`, `storePath` optional string) nested under `AgentSchema` in `src/config/schemas/agent.js`; verify with `node -e` that `AgentSchema.parse({})` yields `memory: { enabled: true, namespace: "thread" }` and an invalid namespace is rejected
- [x] 1.2 Add `agent.memory` defaults to `config.yaml` in alphabetical key order; verify `loadConfig()` exposes `config.agent.memory` with defaults after `_resetConfigCache()`
- [x] 1.3 Extend `tests/unit/config/schemas/agent.test.js` with memory-schema cases (defaults, custom values, invalid namespace rejection, env override); verify the test file passes with `node --test`

## 2. Persistent Store Factory

- [x] 2.1 Create `src/agent/storeBackend.js` exporting `createPersistentStore(config)` and a `PersistentStore` class extending `InMemoryStore` with JSON-file hydration at construction and atomic (temp + rename) persistence after mutating batches; verify with a scratch script that put/get round-trips and a second instance hydrates from the same path
- [x] 2.2 Implement disabled-path (`enabled: false` → `null`), default store path resolution against `config.appPath` (`memory/store/store.json`), directory creation, and corrupt-file fallback (empty store + warning); verify each branch with the unit tests from 2.3
- [x] 2.3 Create `tests/unit/storeBackend.test.js` covering: disabled → null, enabled → store instance, cross-instance persistence, directory creation, corrupt-file fallback, namespace isolation via store operations; verify all tests pass with `node --test`

## 3. Orchestrator Wiring

- [x] 3.1 Add a namespace-factory helper (thread/assistant/static strategies, `"memories"` prefix, `"default"` fallbacks) in `src/agent/storeBackend.js`; verify with unit tests that each strategy returns the expected namespace array from a mock context
- [x] 3.2 Wire `src/agent/deepAgents.js`: construct the persistent store, add the conditional `/memories/` route to the `CompositeBackend` with a `StoreBackend({ store, namespace })`, and replace `store: new InMemoryStore()` with `persistentStore ?? new InMemoryStore()`; verify the module imports cleanly (`node -e "import('./src/agent/deepAgents.js')"`) and disabled config yields no `/memories/` route
- [x] 3.3 Add routing/wiring unit tests (route resolution for `/memories/` paths, route absence when disabled, shared store instance); verify they pass with `node --test`

## 4. Integration Verification

- [x] 4.1 Run the related test files (`tests/unit/storeBackend.test.js`, `tests/unit/config/schemas/agent.test.js`, `tests/unit/contextBackend.test.js`, `tests/unit/coreBackend.test.js`) and `npm run lint`; verify all pass
- [x] 4.2 Verify the application starts without crashing (`npm start` under a timeout); verify no store file is created when `agent.memory.enabled: false`

## Workflow follow-up

- Archive the change and push to the PR (handled by the create-feature pipeline).