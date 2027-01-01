# Proposal

## Why

When multiple agents or users share a memory namespace, a compromised or manipulated agent could write malicious instructions into shared memory that propagate to all consumers. This is a prompt-injection propagation vector. Without read-only enforcement, madz's shared memory store is writable by any agent with memory access, making it vulnerable to memory poisoning attacks.

## What Changes

- Add a `readOnlyNamespaces` configuration field to `AgentMemorySchema` for per-namespace access control
- Enforce read-only restrictions at the `PersistentStore.batch()` level, rejecting mutations targeting read-only namespaces
- Surface a clear error message when a write is rejected, guiding the agent to write to its own namespace
- Maintain full backward compatibility: default empty config means all namespaces remain writable

## Capabilities

### New Capabilities
- `memory-namespace-access-control`: Read-only enforcement for memory namespaces, preventing writes to configured read-only namespaces while allowing unrestricted reads

### Modified Capabilities
- `persistent-store-memory`: The `AgentMemorySchema` gains a new `readOnlyNamespaces` field; `PersistentStore.batch()` gains namespace-level write gating

## Impact

- **Config schema**: `src/config/schemas/agent.js` — new field on `AgentMemorySchema`
- **Store backend**: `src/agent/storeBackend.js` — `PersistentStore` constructor and `batch()` method modified
- **Tests**: `tests/unit/storeBackend.test.js` — new test cases for read-only enforcement
- **Dependencies**: None — pure JavaScript object lookup, no new packages
- **APIs**: No external API changes; internal store interface unchanged for reads

## Non-goals

- Content filtering on writes (rejected: fragile, bypassable)
- Separate store instances per agent (rejected: loses shared-memory benefit)
- Changes to the file-based memory tool (`src/tools/memory/index.js`)
- Runtime dynamic namespace creation or deletion