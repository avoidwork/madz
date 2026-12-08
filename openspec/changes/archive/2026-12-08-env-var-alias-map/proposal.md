# Proposal

## Why

madz resolves configuration from environment variables whose names it derives from config paths. Some deployments supply variables whose names madz does not derive and cannot change — the names are fixed by whatever supplies them (e.g., a runtime environment injects `JIRA_CORP_TOKEN` where madz expects `JIRA_TOKEN`). Those variables are invisible to the loader: `syncEnv` gates every variable on a prefix allowlist and silently skips a name that fails it. This change adds an explicit lookup map, supplied entirely through the environment as base64-encoded JSON, that maps each externally-supplied variable name onto the environment variable madz already expects for that setting, and overrides whatever value already sits at that destination.

## What Changes

- Add a module-level constant in `src/config/loader.js` naming the map environment variable (e.g., `MADZ_ENV_ALIAS_MAP`).
- Add a reader function that reads the map env var, treats an unset variable as "no map", decodes base64 JSON, and validates it strictly. Invalid base64, non-object JSON, arrays, nested objects, and empty keys or values each throw an error naming the map variable and the defect.
- Resolve the map's value (`DESTINATION_ENV_VAR`) — an environment variable name, not a config path — to the config dot-path madz already derives for it via the existing reverse map.
- Read the source variable's (`REAL_ENV_VAR`) value from the environment at resolution time and write it to the destination path.
- Apply the map as the final step of config-structure work in `loadConfig()` — after `syncEnv` and after `_resolveEnvRecursively`. This ordering is load-bearing: applying it earlier lets a later pass overwrite the mapped value.
- Override the destination unconditionally. Because `applyDotPath` is idempotent and will not overwrite an existing value, the map pass uses a write primitive that does overwrite (`assignPath` from `src/config/patch.js`).
- Add unit tests and an integration test covering decode, each validation defect, allowlist bypass, source-supplies-value, override-destination, last-application ordering, and unset map.
- Document the map in `docs/CONFIGURATION.md` following the existing env-var table format.

## Capabilities

### New Capabilities

- `env-var-alias-map`: The capability to remap externally-supplied environment variable names onto the environment variable names madz derives for config paths, via an environment-only base64-encoded JSON lookup map that overrides the destination.

### Modified Capabilities

- `env-config-materialization`: The existing capability that materializes config structure from environment variables gains a requirement for the explicit alias map that overrides the destination and is applied last.

## Impact

- `src/config/loader.js` — add the map constant, reader, and the final application pass in `loadConfig()`.
- `src/config/patch.js` — reuse `assignPath` for the overwrite primitive.
- `tests/unit/config_loader.test.js` — unit tests.
- `tests/integration/syncEnv.test.js` — integration test.
- `docs/CONFIGURATION.md` — documentation.

## Non-goals

- No change to `config.yaml` handling; the map is environment-only and `config.yaml` is never edited, mounted, or overridden for it.
- No widening of the `${VAR}` grammar or naming conventions.
- No heuristic or prefix matching of variable names.
- No logging of resolved values at any level.
