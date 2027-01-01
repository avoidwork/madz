# Proposal

## Why

madz memory today is checkpoint-based: conversation state is saved per thread and restored only when the same thread resumes. Anything the agent learned in one session is invisible in the next. There is no cross-session memory — the agent cannot remember a preference, a decision, or a fact from last week's work. The deepagents SDK already ships `StoreBackend`, a durable key-value backend over LangGraph's `BaseStore`; madz should integrate it behind an opt-in config flag instead of owning namespacing and scoping itself.

## What Changes

- Add an `agent.memory` config section (`enabled`, `namespace`, `storePath`) validated by a new zod schema in `src/config/schemas/agent.js`.
- Add a durable `BaseStore` implementation (`FileStore`) that persists items as JSON under `storePath` inside the memory directory, with atomic writes, corrupt-file detection, and namespace-label validation that rejects traversal.
- Add a `createStoreBackend()` factory in `src/agent/storeBackend.js` that returns a deepagents `StoreBackend` wired to the durable store, with a namespace strategy (`thread` | `assistant` | `static`) deciding key scoping.
- Wire the store into the orchestrator in `src/agent/deepAgents.js`: when `agent.memory.enabled`, replace the ephemeral `InMemoryStore` passed to `createDeepAgent` with the durable store and route a `/memories/` path prefix on the composite backend to the `StoreBackend`.
- When `enabled` is false or the section is absent, no store backend is attached and behaviour is unchanged (default off).

## Capabilities

### New Capabilities

- `cross-session-memory`: Durable, opt-in agent memory that persists across sessions via a `StoreBackend` over a file-backed LangGraph store, with configurable namespace scoping (`thread`, `assistant`, `static`), path-traversal-safe namespace labels, PII redaction on store writes, and unchanged default behaviour when disabled.

### Modified Capabilities

<!-- None. The default (disabled) path preserves existing behaviour exactly. -->

## Impact

- **Code**: `src/config/schemas/agent.js` (new `AgentMemorySchema`), `src/agent/storeBackend.js` (new), `src/agent/deepAgents.js` (store wiring), `config.yaml` (documented defaults).
- **Dependencies**: none new — `deepagents` ^1.18.0 already exports `StoreBackend`; `@langchain/langgraph-checkpoint` already provides `BaseStore`.
- **Tests**: new unit tests for the schema, the file store, and the backend factory; integration test for cross-session persistence.
- **Security**: the store is durable plaintext on disk under the memory directory (already inside the sandbox allowlist); namespace labels are validated to prevent traversal; store writes pass through the shared PII redactor.

## Non-goals

- No vector/semantic search over the store (no embeddings index).
- No migration of existing checkpoint data into the store.
- No UI surface for browsing store contents (the TUI memory panel is unchanged).
- No change to the default configuration — the feature ships disabled.