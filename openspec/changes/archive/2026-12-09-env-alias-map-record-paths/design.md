# Design

## Context

`applyEnvAliasMap` (`src/config/loader.js`) resolves the alias map's destination through a direct `reverseMap.get(destVar)` lookup. `buildReverseMap` registers `z.record()` containers as `__record__:<PREFIX>` marker keys, not concrete leaf names, because the dynamic key is only known at runtime. `syncEnv` already handles this with a record-pattern matching branch; `applyEnvAliasMap` has none, so every record-typed destination (`mcp.*`, `api.credentials.*`, `vector.projects.*`, nested `mcp.<server>.env`/`headers`) throws at startup.

## Goals / Non-Goals

**Goals:**
- Record-typed destinations resolve in `applyEnvAliasMap` exactly as they do in `syncEnv`.
- One shared resolution implementation so the two paths cannot drift (DRY).
- Strict destination validation preserved: invalid destinations still throw.

**Non-Goals:**
- Fixing `skillAgentMap` (array-typed, not a record) — separate ticket.
- Changing alias map validation or apply-last ordering.

## Decisions

1. **Extract, don't duplicate.** The env-name → dot-path resolution (reverse-map lookup, indexed-array resolution, record-pattern matching with sub-path templates and nested record fields, heuristic fallback) is extracted verbatim from `syncEnv` into a module-private helper `_resolveEnvNameToDotPath(envName, reverseMap, knownSections, allowHeuristic)`. Both `syncEnv` and `applyEnvAliasMap` call it. The narrower alternative — adding a record-pattern loop only inside `applyEnvAliasMap` — was rejected because it duplicates ~100 lines and invites drift.
2. **Heuristic fallback excluded for the alias map.** `_derivePathFromEnvName` never returns null (it lowercases and joins segments as a last resort), which would let the alias map write to arbitrary config paths. The helper takes an `allowHeuristic` flag; `applyEnvAliasMap` passes `false`, preserving the existing strict-throw behavior (test at `tests/unit/config_loader.test.js` "throws when the destination does not resolve to a config path").
3. **Record pattern collection stays inside the helper.** The `__record__:`/`__subpath__:`/`__record_subpath__:` marker scan runs only when the direct lookup and indexed-array resolution miss, keeping `syncEnv`'s hot loop cost profile unchanged for direct hits.

## Risks / Trade-offs

- The helper rebuilds the record-pattern index on each miss; for `syncEnv` this is per env var, same as before the extraction (the index was previously built once per `syncEnv` call). The reverse map is small (hundreds of entries) and the map is cached, so the cost is negligible.
- Widening which destinations the alias map can write is intentional (the docs already promise it); strict validation bounds it to schema-derived paths.