# Design

## Context

`src/config/loader.js` implements two distinct env mechanisms:

1. **Direct env→config resolution** — `syncEnv()` materializes missing config structure from env vars, and `_resolveEnvRecursively()` resolves env-var overrides through the schema-driven reverse map. This is the supported path and stays.
2. **Alias-map remapping** — `ENV_ALIAS_MAP_VAR` (`MADZ_ENV_ALIAS_MAP`) holds a base64-encoded JSON map `{ [REAL_ENV_VAR]: [DESTINATION_ENV_VAR] }`. `readEnvAliasMap()` validates it; `applyEnvAliasMap()` resolves destinations via the reverse map and writes source values as the final config-structure step in `loadConfig()`. This layer is removed.

The issue's audit findings pin the exact locations: the constant (~line 24), `readEnvAliasMap()` (~line 512), `applyEnvAliasMap()` (~line 570), and the call site in `loadConfig()` (~line 845). Tests carry ~32 alias-map references in `tests/unit/config_loader.test.js` and ~7 in `tests/integration/syncEnv.test.js`. Docs carry the table row and export example in `docs/CONFIGURATION.md` (~lines 352, 368).

## Goals / Non-Goals

**Goals:**
- Delete the alias-map layer completely: constant, both functions, call site, tests, docs.
- Keep direct env passthrough (`syncEnv` / `_resolveEnvRecursively`) fully intact and still tested.
- Remove the `env-var-alias-map` capability spec and the alias-map requirement in `env-config-materialization` via OpenSpec deltas.
- Keep `npm run test`, `npm run lint`, and `npm run coverage` green.

**Non-Goals:**
- No replacement remapping mechanism.
- No deprecation warning or shim for `MADZ_ENV_ALIAS_MAP` (the variable is silently ignored).
- No changes to `DROPPED_KEYS`, `buildReverseMap`, `_reverseMapCache`, or `decodeBase64Json` (the latter is used by other code at ~line 460 and must stay).

## Decisions

1. **Full removal, no deprecation cycle.** Dead configuration paths rot; proper Docker env handling makes the layer strictly redundant. The issue explicitly rejects the deprecate-and-keep alternative.
2. **Surgical deletion in loader.js.** Remove only the four audit-identified items plus their JSDoc blocks and the section header comment. `decodeBase64Json()` and the reverse-map cache are shared with the direct-resolution path and are kept.
3. **Delete alias-map test cases, keep everything else.** The `readEnvAliasMap` / `applyEnvAliasMap` describe blocks and the `applyEnvAliasMap integration` block are removed along with their imports; all direct-passthrough tests remain, preserving coverage of the surviving behavior.
4. **Spec removal via REMOVED deltas.** The `env-var-alias-map` capability is removed requirement-by-requirement (each with Reason/Migration), and the single "Alias map overrides destination" requirement is removed from `env-config-materialization`. Archiving syncs both removals into `openspec/specs/`.

## Risks / Trade-offs

- **Breaking change for alias-map users.** Mitigation: the issue mandates removal; migration is trivial (pass env vars directly).
- **Unused-import lint errors after test edits.** Mitigation: remove the deleted symbols from test import lists in the same edit; lint run verifies.
- **Accidental deletion of non-alias-map tests.** Mitigation: only the identified describe blocks and imports are touched; the full suite must pass afterwards.