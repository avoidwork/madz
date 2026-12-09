# Proposal

## Why

`applyEnvAliasMap` cannot target record-typed config paths (`mcp.*`, `api.credentials.*`, `vector.projects.*`): the destination lookup is a direct `reverseMap.get()` with no record-pattern branch, so remapping an injected variable onto e.g. `MCP_<SERVER>_URL` throws at startup. This contradicts `docs/CONFIGURATION.md`, which states the destination "is resolved through the existing reverse map to the config path it derives" — the reverse map does contain the record markers; `applyEnvAliasMap` just never consults them (issue #2319).

## What Changes

- Extract the "env name → dot path" resolution from `syncEnv` into a shared helper (`_resolveEnvNameToDotPath`) covering the reverse-map lookup, indexed-array resolution, record-pattern matching (dynamic keys, sub-path templates, nested record fields), and the heuristic fallback.
- Call the shared helper from both `syncEnv` and `applyEnvAliasMap`, so record-typed destinations (`MCP_<SERVER>_URL` → `mcp.<server>.url`, `MCP_<SERVER>_HEADERS` → `mcp.<server>.headers`) resolve identically in both paths.
- Preserve strict destination validation: the alias map excludes the heuristic fallback, so a genuinely invalid destination still throws naming the variable and the destination.
- Add unit tests for record destination and record sub-path destination resolution.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `env-var-alias-map`: the "Destination resolves the config path" requirement is extended — destination resolution now includes record-pattern matching for record-typed config paths, while invalid destinations still throw.

## Impact

- `src/config/loader.js` — new shared `_resolveEnvNameToDotPath` helper; `syncEnv` and `applyEnvAliasMap` both delegate to it.
- `tests/unit/config_loader.test.js` — two new tests in the `applyEnvAliasMap` block.
- No API, dependency, or config-schema changes. `syncEnv` behaviour is unchanged.

## Non-goals

- Fixing `skillAgentMap` (a `z.array(z.object(...))`, not a record) — `assignPath` writing onto an array is a separate defect and gets its own ticket.
- Changing the alias map's validation rules or its apply-last ordering.