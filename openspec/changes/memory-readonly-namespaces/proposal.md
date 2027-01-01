# Proposal

## Why

Memory access today is all-or-nothing: an agent either has memory access or it does not. A research subagent that should only consult a curated knowledge base cannot be prevented from overwriting it, and a reviewer that should only read an audit trail cannot be stopped from editing it. The only current expression of that constraint is denying memory access entirely, which costs the agent the read it legitimately needs. Filesystem permissions cannot help because madz runs as a single user — enforcement must live in madz.

## What Changes

- Add a `memory.namespaces` config section: an array of `{ path, readOnly }` declarations validated by the Zod `MemorySchema`. Absent or empty means no enforcement (all writable, as today).
- Add a `src/memory/namespaces.js` enforcement module that resolves a candidate write path through the existing symlink-aware resolver in `src/sandbox/pathResolver.js` before comparing it against namespace rules, and refuses writes under read-only namespaces with a domain error naming the namespace.
- Enforce on every memory write path: `writeMemoryFile` (`src/memory/writer.js`) and the memory tool's create/update/delete actions (`src/tools/memory/index.js`). Reads and lists are never gated.
- Fail closed: an unresolvable path (symlink loop, permission error) is refused, not allowed.
- Error hygiene: refusal errors name the namespace but never disclose the full resolved filesystem path.

## Non-goals

- A separate read-only memory tool (rejected: doubles the tool surface and the constraint stays advisory).
- Filesystem-permission enforcement (rejected: single-user process cannot distinguish read from write).
- Per-agent or per-user namespace profiles (single global config for this change).
- Changes to the sandbox path resolver itself (reuse only).

## Capabilities

### New Capabilities
- `memory-namespace-enforcement`: Read-only namespace declarations for memory, resolve-before-compare write enforcement on all memory write paths, fail-closed resolution, deterministic overlap resolution (most specific prefix wins), and non-disclosing refusal errors.

### Modified Capabilities

(none — no existing capability's requirements change; `memory-system` and `sandbox-rte` behavior is untouched, the resolver is reused as-is)

## Impact

- **Code:** `src/config/schemas/memory.js` (new `namespaces` field), new `src/memory/namespaces.js`, `src/memory/writer.js` (guard in `writeMemoryFile`), `src/tools/memory/index.js` (guard in create/update/delete).
- **Config:** optional `memory.namespaces` section in `config.yaml`; default empty preserves current behavior exactly.
- **Dependencies:** none — reuses `src/sandbox/pathResolver.js`.
- **Tests:** new `tests/unit/memory/namespaces.test.js`; additions to `tests/unit/config/schemas/memory.test.js`, `tests/unit/memory/writer.test.js`, `tests/unit/tools_memory.test.js`.