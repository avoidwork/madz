# Proposal

## Why

The orchestrator agent is constructed with `store: new InMemoryStore()` in `src/agent/deepAgents.js`, so everything the agent persists through LangGraph's store channel dies with the process. Conversation state already survives restarts via the SQLite checkpointer, but the store channel has no durable equivalent. The deepagents library ships a `StoreBackend` that maps filesystem operations onto a `BaseStore`, so the agent can be given a persistent virtual filesystem that survives across sessions.

## What Changes

- Add an `agent.memory` configuration section (`enabled`, `namespace` enum, optional `storePath`) to the agent config schema and `config.yaml`.
- Add a persistent store factory at `src/agent/storeBackend.js` that returns a file-backed `BaseStore` (JSON durability over `InMemoryStore` semantics) or `null` when disabled.
- Add a `/memories/` route on the orchestrator's `CompositeBackend`, resolving to a deepagents `StoreBackend` configured with a namespace factory derived from `agent.memory.namespace`.
- Replace `store: new InMemoryStore()` with the persistent store when enabled; keep `InMemoryStore` as the disabled-path fallback.
- `src/agent/coreBackend.js` and `src/agent/contextBackend.js` are unchanged.

## Capabilities

### New Capabilities

- `persistent-store-memory`: Cross-session persistent agent memory — the `agent.memory` config contract, the persistent store factory (durability, path resolution, disabled fallback), the `/memories/` CompositeBackend route with namespace strategies, and the store replacement in the orchestrator.

### Modified Capabilities

<!-- None. The checkpointer and ephemeral-memory specs are unaffected: this change adds a new persistence channel without altering existing requirement behavior. -->

## Impact

- **Code:** `src/config/schemas/agent.js` (new nested schema), `config.yaml` (new defaults), `src/agent/storeBackend.js` (new module), `src/agent/deepAgents.js` (CompositeBackend routes + store option).
- **Dependencies:** none added — uses existing `deepagents` (`StoreBackend`) and `@langchain/langgraph` (`InMemoryStore`/`BaseStore`).
- **Systems:** agent store channel becomes durable; a JSON store file appears under the app's `memory/` directory when enabled.
- **Tests:** new unit tests for the schema, factory, and routing; existing backend tests unaffected.

## Non-goals

- Changes to `coreBackend.js` (LocalShellBackend) or `contextBackend.js` (FilesystemBackend).
- Store GC/eviction policies (existing `memory.gc` covers filesystem memory).
- Multi-process concurrent write locking (single-process assumption, same as the checkpointer).
- Adding a SQLite store dependency.