# Design

## Context

See proposal.md — Why. Memory writes flow through two paths: `writeMemoryFile` in `src/memory/writer.js` (resolves its directory via `ensureDir(config.appPath, subdirectory)` from `src/memory/paths.js`) and the memory tool's `memoryImpl` in `src/tools/memory/index.js` (computes entry paths via `getEntryPath`). The sandbox already ships a symlink-aware resolver in `src/sandbox/pathResolver.js` (`resolvePath`, `realResolveSafe`) that handles non-existent paths, dangling symlinks, symlink loops, and fail-closed semantics. Config is Zod-validated in `src/config/schemas/memory.js`.

## Goals / Non-Goals

**Goals:**
- One enforcement guard, reused by both write paths.
- Resolution strictly before comparison, via the existing sandbox resolver.
- Zero behavior change when `memory.namespaces` is absent or empty.

**Non-Goals:**
- Gating reads, lists, or GC/retention internals (system-internal writes are out of scope; only agent-facing write paths are enforced).
- Per-agent namespace scoping.

## Decisions

1. **New module `src/memory/namespaces.js` with a single guard.** Exports `ReadOnlyNamespaceError` (extends `Error`, `name = "ReadOnlyNamespaceError"`, `code = "EREADONLYNS"`) and `assertWritableMemoryPath(absPath, namespaces, memoryDir)`. Rationale: both write paths need identical semantics; a shared module keeps them from drifting. Alternative considered: inline checks in each caller — rejected, duplicates the resolution logic.

2. **Reuse `resolvePath` from `src/sandbox/pathResolver.js`.** The guard calls `resolvePath(absPath, [memoryDir])` to obtain the symlink-resolved real path (and to fail closed when resolution fails, since `resolvePath` returns `allowed: false` with no `realPath` on unresolvable input). Namespace paths are resolved the same way (via `realRule`-style resolution: `resolve(memoryDir, nsPath)`) and matched as directory prefixes. Rationale: the issue mandates reuse; the resolver already handles non-existent paths and dangling symlinks. Alternative: `realpathOfExisting` from `src/memory/paths.js` — rejected, it is async and does not follow dangling symlinks to their target.

3. **Most-specific-prefix wins, ties by declaration order.** Among matching namespace rules, the longest resolved prefix wins; equal lengths keep the first declared. Rationale: deterministic and least-surprising (a nested writable namespace can re-open a sub-path of a read-only one). Alternative: refuse on any overlap — rejected as less useful and less predictable.

4. **Enforce on create/update/delete only.** `read` and `list` never consult the guard. Rationale: the feature is about preventing mutation, not disclosure; the issue's testing strategy requires reads to succeed.

5. **Error message hygiene.** The error message is `Memory namespace "<ns>" is read-only` — it names the namespace as declared, never the resolved absolute path. Rationale: the issue's security consideration.

6. **Config shape.** `namespaces: z.array(z.object({ path: z.string().min(1), readOnly: z.boolean() })).default([])` on `MemorySchema`. Namespace paths are relative to `config.memory.directory`; absolute paths are rejected by the schema (min-length plus guard-side containment via the resolver). Rationale: keeps declarations portable across deployments.

## Risks / Trade-offs

- **Check-then-use gap** (resolve, then write): the guard resolves before the write; a symlink swapped between check and write is a TOCTOU window inherent to in-process enforcement → Mitigation: documented; the write paths use the resolved directory, and the window requires local filesystem write access which already implies the threat model is out of scope.
- **False refusals on broken filesystems** (fail closed) → Mitigation: errors are explicit and name the namespace; operators can inspect config.
- **Regression risk to existing tests** → Mitigation: default empty namespaces short-circuit the guard before any filesystem resolution.
- **Performance** (extra realpath per write) → Mitigation: memory writes are low-frequency; blocking sync resolution matches the existing resolver's design.

## Migration Plan

No migration. The feature is opt-in via config; rollback is removing the `memory.namespaces` section.