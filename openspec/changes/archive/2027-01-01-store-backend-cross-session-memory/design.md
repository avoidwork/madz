# Design

## Context

See proposal.md — Why. madz builds its orchestrator in `createDeepAgentsOrchestrator()` (`src/agent/deepAgents.js`), which today passes an ephemeral `new InMemoryStore()` to `createDeepAgent` and composes a `CompositeBackend` (core `LocalShellBackend` + a `/memory/context` route to a `FilesystemBackend`). The installed `deepagents` ^1.18.0 exports `StoreBackend`, a `BackendProtocolV2` adapter over LangGraph's `BaseStore` with a configurable static or factory namespace. `@langchain/langgraph-checkpoint` exports `BaseStore` (abstract, with `get`/`put`/`search`/`batch` and built-in `validateNamespace` rejecting empty labels, `.`, `:`, NUL, and the reserved `langgraph` root). No durable `BaseStore` implementation ships with the installed packages — only `InMemoryStore`.

## Goals / Non-Goals

**Goals:**

- Opt-in durable memory: one config flag flips the agent's store from ephemeral to file-backed with zero behavioural change when off.
- Reuse the SDK's `StoreBackend` for namespacing/scoping semantics rather than reimplementing them.
- Keep the durable file inside the memory directory (already sandbox-allowlisted) and PII-safe.

**Non-Goals:**

- No vector index, no embeddings, no semantic search over the store.
- No new npm packages.
- No TUI or API surface for store contents.

## Decisions

### D1: Implement `FileStore extends BaseStore` in `src/agent/storeBackend.js`

The SDK's `StoreBackend` needs a `BaseStore`; none of the installed packages provide a durable one. `FileStore` persists the whole store as a single JSON document (`{ version, items: { "<ns joined by \\u0000>": { "<key>": item } } }`) written atomically (write temp file + rename) after each mutation batch.

- **Alternative rejected — SQLite-backed store:** adds a dependency and a second persistence format alongside the existing checkpoint DB; YAGNI for a key-value memory file.
- **Alternative rejected — one file per item:** filesystem churn and partial-write risk; a single document matches the store's small expected footprint.

Concurrency: mutations are serialized through an internal promise chain inside `FileStore`, so concurrent writes to the same key apply in order and the file is never written concurrently.

Corrupt file: on load, `JSON.parse` failure throws an error naming the file path — never a silent empty store. Absent file: treated as empty; created on first write.

### D2: Namespace strategy resolved by a factory in `createStoreBackend()`

`createStoreBackend({ strategy, store })` returns a `StoreBackend` whose `namespace` option is a factory:

- `thread` → `["madz", "thread", <thread_id from config>]`
- `assistant` → `["madz", "assistant", <assistantId from config metadata>]`
- `static` → `["madz", "static"]`

The factory reads the LangGraph runnable config (`configurable.thread_id`, `metadata.assistant_id`) exactly like the SDK's own legacy resolution, so scoping follows the runtime, not construction time. Labels are sanitized: any component failing the store's `validateNamespace` rules (notably `..`, `.`, `:`) is refused with a clear error before any write — traversal cannot escape the namespace.

- **Alternative rejected — static namespace arrays per strategy:** the thread id is only known at request time; a static array would freeze it at orchestrator construction.

### D3: Wiring in `createDeepAgentsOrchestrator()`

When `config.agent.memory.enabled`:

1. Construct the `FileStore` at `resolve(appPath, storePath)`; validate the resolved path stays under the memory directory (reject otherwise — the store must never live outside the sandbox-allowlisted memory tree).
2. Pass the `FileStore` as the `store` option to `createDeepAgent` (replacing `new InMemoryStore()`), so the graph's execution-context store is durable.
3. Add a `/memories/` route on the existing `CompositeBackend` mapped to the `StoreBackend`, giving the agent a filesystem-visible persistent area alongside the context route.

When disabled, the code path is byte-identical to today (`InMemoryStore`, two-route composite).

### D4: Config schema `AgentMemorySchema` in `src/config/schemas/agent.js`

```js
AgentMemorySchema = z.object({
  enabled: z.boolean().default(false),
  namespace: z.enum(["thread", "assistant", "static"]).default("thread"),
  storePath: z.string().default("memory/store/store.json"),
});
```

Added to `AgentSchema` as `memory: AgentMemorySchema.default({})`. Zod's enum rejection covers the "unknown namespace" requirement.

### D5: PII redaction on writes

`FileStore.put` passes string values through the shared `redactPIIFromObject` (`src/shared/logger.js`) before persisting, reusing the existing redactor rather than introducing a new one. Redaction is unconditional (the shared redactor is always-on in this codebase, matching telemetry behaviour).

## Risks / Trade-offs

- [Single JSON document grows unbounded] → Memory writes are agent-driven and small; documented limitation, GC is out of scope. Mitigation: store path is inspectable and operators can delete the file.
- [Atomic rename not supported on all filesystems] → Target is the local memory directory (POSIX + Docker volumes); rename-atomicity holds there.
- [Concurrent madz processes writing the same store file] → Last-writer-wins per batch; single-process assumption documented, matches the existing SQLite checkpointer's single-writer model.
- [`thread` strategy leaks thread ids into namespace labels] → Labels are validated (no `.`/`:`/NUL/empty); thread ids are UUIDs in practice.

## Migration Plan

None required — the feature ships disabled. Rollback is deleting the config section; the store file is inert data.