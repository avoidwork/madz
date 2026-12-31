# Design

## Context

See proposal.md — Why. The orchestrator (`src/agent/deepAgents.js`) builds a `CompositeBackend` over a `LocalShellBackend` default with a `/memory/context` route to a `FilesystemBackend`, and constructs the deep agent with `store: new InMemoryStore()`. The checkpointer (`src/session/checkpointer.js`) already demonstrates the project's persistence pattern: a synchronous factory resolving paths against `config.appPath`, creating directories, and returning a LangGraph instance. deepagents 1.18.x exports `StoreBackend` with `StoreBackendOptions { store?, namespace? }` where `namespace` accepts a static array or a `StoreBackendNamespaceFactory` `(context) => string[]` receiving `{ state, config, assistantId }`.

## Goals / Non-Goals

**Goals:**
- Durable store channel with zero new dependencies.
- Disabled path byte-identical to current behavior.
- One store instance shared by the agent and the `/memories/` route.

**Non-Goals:**
- Store GC/eviction, multi-process locking, SQLite store dependency, changes to `coreBackend.js`/`contextBackend.js`.

## Decisions

### D1: JSON-file-backed store over SQLite or a new dependency

No SQLite *store* package exists in the dependency tree (`@langchain/langgraph-checkpoint-sqlite` is a checkpointer only). Alternatives considered: (a) add `@langchain/langgraph-checkpoint-*` store package — expands dependency surface for low write volume; (b) custom `BaseStore` subclass over SQLite via `better-sqlite3` — more code, more failure modes; (c) extend `InMemoryStore` with JSON-file hydration/persistence — inherits full LangGraph store semantics (batch, search, namespaces) and adds ~60 lines. Chosen: (c). Durability via atomic write (temp file + `renameSync`). Trade-off: whole-file rewrite per mutation; acceptable for agent-memory-scale data (same order as the context files).

### D2: Namespace enum `thread | assistant | static`

Constrains the factory to three well-defined isolation strategies matching deepagents' `StoreBackendNamespaceFactory` contract. `"thread"` reads `context.config?.configurable?.thread_id` (fallback `"default"`); `"assistant"` reads `context.assistantId` / `context.config?.metadata?.assistant_id` (fallback `"default"`); `"static"` returns `["memories"]`. All strategies prefix with `"memories"` so store namespaces are self-describing. Alternative — free-form namespace template strings — rejected: exposes user-controlled path segments into store namespaces without validation.

### D3: Route prefix `/memories/` (plural)

The existing context route is `/memory/context` (derived from `config.memory.contextDir`). CompositeBackend matches on path-segment boundaries, so `/memories/` would not collide even if singular, but the distinct prefix keeps routing unambiguous and self-documenting. The route is added conditionally via object spread so disabled config produces the exact current routes object.

### D4: Synchronous factory

`createPersistentStore(config)` is synchronous, mirroring `createCheckpointer`. JSON hydration at construction is a single small file read; the call site (`createDeepAgentsOrchestrator`) is already async but a sync factory keeps the module testable in isolation and consistent with the checkpointer pattern.

### D5: Store path resolution

`storePath` resolves against `config.appPath` (the immutable application root, like `checkpointer.js`), not `process.cwd()` which the TUI moves via `safeChdir()`. Default: `memory/store/store.json` under the app root. The parent directory is created with `mkdirSync(recursive)`.

## Risks / Trade-offs

- [Whole-file rewrite per mutation] → Acceptable at agent-memory scale; atomic rename prevents corruption on crash. If volume grows, swap the internals for SQLite behind the same factory signature.
- [Corrupt store file from external tampering] → Hydration wraps `JSON.parse` in try/catch and falls back to an empty store with a logged warning rather than crashing startup.
- [deepagents API drift] → `StoreBackend`/`StoreBackendOptions` verified against installed 1.18.x typings; the route is conditionally constructed so a missing export fails loudly at construction, not silently.
- [Config cache in tests] → `loadConfig()` is memoized; tests use `_resetConfigCache()` and pass explicit config objects to the factory to avoid cache coupling.

## Architecture

```
createDeepAgentsOrchestrator(checkpointer)
  │
  ├─ createPersistentStore(config)          ← src/agent/storeBackend.js (new)
  │     enabled=false → null
  │     enabled=true  → PersistentStore (InMemoryStore + JSON file at storePath)
  │
  ├─ CompositeBackend(coreBackend, {
  │     "/memory/context": contextBackend,           (unchanged)
  │     "/memories/": StoreBackend({                 (new, when enabled)
  │        store: persistentStore,
  │        namespace: namespaceFactory(agent.memory.namespace)
  │     })
  │  })
  │
  └─ createDeepAgent({
       store: persistentStore ?? new InMemoryStore(), (replaced)
       backend, ...
     })
```

## Migration Plan

No migration. The feature defaults to enabled with a fresh store file; existing behavior is preserved exactly when `agent.memory.enabled: false`. Rollback = set `enabled: false` (or revert the branch); the store file is inert data.