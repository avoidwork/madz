# Design

## Context

See proposal.md — Why. The `PersistentStore` class in `src/agent/storeBackend.js` extends `InMemoryStore` and overrides `batch()` to persist mutations. The `AgentMemorySchema` in `src/config/schemas/agent.js` defines the `agent.memory` config section. The `createPersistentStore()` factory reads config and constructs the store.

## Goals / Non-Goals

**Goals:**
- Gate mutations at the store level so all write paths are covered
- Zero-overhead check for the common case (empty readOnlyNamespaces)
- Backward compatible — no config changes required for existing deployments

**Non-Goals:**
- Runtime dynamic namespace management
- Per-key or per-item access control (namespace-level only)
- Changes to the file-based memory tool

## Decisions

### 1. Enforcement at PersistentStore.batch() level

**Decision:** Gate mutations in `PersistentStore.batch()` rather than at the tool layer.

**Rationale:** The store is the single chokepoint for all write operations. Gating here covers direct store usage, the composite backend route, and any future write paths. Tool-level gating would miss direct store access.

**Alternative considered:** Tool-level gating in `src/tools/memory/index.js`. Rejected because it only covers one write path and the file-based tool is a separate system.

### 2. Constructor injection of readOnlyNamespaces

**Decision:** Pass `readOnlyNamespaces` to `PersistentStore` via the constructor.

**Rationale:** The store needs the config at construction time. `createPersistentStore()` already reads `config.agent.memory`, so passing the field through is natural. Avoids a global config lookup inside the store.

**Alternative considered:** Reading config lazily inside `batch()`. Rejected because it couples the store to the config loader and makes testing harder.

### 3. Namespace prefix matching via first-segment comparison

**Decision:** Match the first element of the namespace array against the config keys.

**Rationale:** Namespaces are arrays like `["memories", "thread-1"]`. The first segment is the logical namespace root. A config key `"memories"` covers all sub-namespaces. This is simple, predictable, and matches how `createNamespaceFactory` builds namespaces.

**Alternative considered:** Full array equality. Rejected because it would require enumerating every thread/assistant ID in config.

### 4. Early-exit optimization

**Decision:** Skip the check entirely when `readOnlyNamespaces` is empty.

**Rationale:** The default config has no read-only namespaces. An empty-object check (`Object.keys().length === 0`) is O(1) and avoids any per-operation overhead for the common case.

## Risks / Trade-offs

- **Risk:** Namespace prefix collision — a config key `"mem"` would match `["memories", ...]` if using substring matching. → **Mitigation:** Use exact first-segment equality, not substring.
- **Risk:** Performance regression on large batches. → **Mitigation:** The check is a single object property lookup per operation; negligible vs. I/O.
- **Trade-off:** Batch-level rejection (all-or-nothing) vs. per-operation filtering. → **Chosen:** Batch-level rejection is simpler and safer — partial writes to a read-only namespace would be confusing.