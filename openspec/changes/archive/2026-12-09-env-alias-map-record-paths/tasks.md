# Tasks

## 1. Shared resolution helper

- [x] 1.1 Extract the env-name → dot-path resolution from `syncEnv` in `src/config/loader.js` into `_resolveEnvNameToDotPath(envName, reverseMap, knownSections, allowHeuristic)` (reverse-map lookup, indexed arrays, record patterns, heuristic fallback gated by `allowHeuristic`)
- [x] 1.2 Call the helper from `syncEnv`, removing the inlined resolution logic

## 2. Alias map record destinations

- [x] 2.1 Call the helper from `applyEnvAliasMap` with `allowHeuristic: false` so record-typed destinations resolve and invalid destinations still throw

## 3. Tests

- [x] 3.1 Add "resolves a record destination to a dynamic key" (`MCP_<SERVER>_URL` → `config.mcp.<server>.url`) in the `applyEnvAliasMap` block of `tests/unit/config_loader.test.js`
- [x] 3.2 Add "resolves a record sub-path destination" (`MCP_<SERVER>_HEADERS` → `config.mcp.<server>.headers`) in the same block
- [x] 3.3 Verify the existing invalid-destination throw test and the full `syncEnv` suite still pass (`npm run test`, `npm run lint`)