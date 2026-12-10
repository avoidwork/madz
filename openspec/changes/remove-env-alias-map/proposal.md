# Proposal

## Why

When madz runs inside a properly configured Docker container, environment variables are already available to the process. The `MADZ_ENV_ALIAS_MAP` remapping layer adds complexity without value: it enlarges the configuration surface, enables a class of bugs (double-mapping, stale mappings), and obscures the "configure Docker correctly" path that should be the single source of truth.

## What Changes

- **BREAKING** Remove the env variable mapping feature: the `MADZ_ENV_ALIAS_MAP` environment variable and its base64/JSON alias-map remapping layer are deleted entirely.
- Remove `ENV_ALIAS_MAP_VAR`, `readEnvAliasMap()`, and `applyEnvAliasMap()` from `src/config/loader.js`, along with the `applyEnvAliasMap(resolved)` call in `loadConfig()`.
- Keep the direct env→config resolution path (`syncEnv()` / `_resolveEnvRecursively()`) untouched — direct env passthrough is unaffected.
- Remove alias-map test cases from `tests/unit/config_loader.test.js` and `tests/integration/syncEnv.test.js`.
- Remove the `MADZ_ENV_ALIAS_MAP` table row and export example from `docs/CONFIGURATION.md`.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `env-var-alias-map`: the entire capability is removed — all requirements (environment-only alias map, destination resolution, source value, applied-last ordering, strict validation, names-only) are deleted.
- `env-config-materialization`: the "Alias map overrides destination" requirement is removed; direct env-var override requirements are unchanged.

## Impact

- **Code:** `src/config/loader.js` (removal of ~110 lines: constant, two exported functions, one call site).
- **Tests:** `tests/unit/config_loader.test.js`, `tests/integration/syncEnv.test.js` (alias-map cases deleted; all other tests kept).
- **Docs:** `docs/CONFIGURATION.md` (table row + example removed).
- **APIs:** the exported symbols `ENV_ALIAS_MAP_VAR`, `readEnvAliasMap`, `applyEnvAliasMap` no longer exist; no other module imports them.
- **Deployments:** existing deployments using proper Docker env configuration are unaffected; deployments relying on `MADZ_ENV_ALIAS_MAP` must pass env vars through directly.

## Non-goals

- No replacement remapping mechanism is added — direct env passthrough already covers the supported configuration path.
- No changes to `syncEnv()`, `_resolveEnvRecursively()`, `DROPPED_KEYS`, or the schema-driven reverse map.
- No deprecation shim or warning for `MADZ_ENV_ALIAS_MAP` — the variable is simply ignored after removal.