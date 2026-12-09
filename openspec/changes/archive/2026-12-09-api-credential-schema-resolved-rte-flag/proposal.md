# Proposal

## Why

The `ApiCredentialSchema` credential gate in `src/config/schemas/api.js` reads
raw `process.env.RTE_LATE_INJECTION` instead of the resolved config, so the
flag set via `config.yaml` or `MADZ_ENV_ALIAS_MAP` does not open the gate and
startup aborts on a credential profile missing `tokenEnv` — a violation of the
`rte-late-injection` spec, which promises the flag is settable via
`config.yaml`. The gate and the runtime `isRteLateInjection()` can also reach
opposite conclusions about the same security-relevant flag (issue #2318).

## What Changes

- Add `src/config/rte.js`: a schema-free module exporting `isRteLateInjection()`
  backed by a settable module-level value (default `false`) and an internal
  `_setRteLateInjection(value)` setter. No import cycle.
- `src/config/schemas/api.js`: the `superRefine` gate consults
  `isRteLateInjection()` from `rte.js` instead of reading
  `process.env.RTE_LATE_INJECTION`.
- `src/config/config.js`: `isRteLateInjection()` delegates to `rte.js` (same
  export surface for existing consumers); `_setResolvedConfig()` syncs the
  `rte.js` value from the config it receives, keeping one source of truth.
- `src/config/loader.js`: `loadConfig()` calls
  `_setRteLateInjection(resolved.rteLateInjection === true)` after
  `applyEnvAliasMap`/`stripNullValues` and before `validateConfig(resolved)`,
  so the schema gate sees the resolved value from every source — env var,
  `config.yaml`, or `MADZ_ENV_ALIAS_MAP`.
- Tests: extend `tests/unit/config/schemas/api.test.js` — rewrite the
  `process.env`-manipulating cases to set the resolved config, add an
  alias-map case, keep the rejection case.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `rte-late-injection`: the "Schema-level credential enforcement is gated
  under late injection" requirement gains scenarios covering the flag supplied
  via `config.yaml` and via `MADZ_ENV_ALIAS_MAP` — the gate must read the
  resolved config, not the raw env var.

## Impact

- **Code:** `src/config/rte.js` (new), `src/config/schemas/api.js`,
  `src/config/config.js`, `src/config/loader.js`.
- **Consumers:** none change — `src/tools/api/index.js`, `src/tui/app.js`,
  `src/provider/openai.js`, `src/provider/azure.js` keep importing
  `isRteLateInjection` from `config.js`.
- **Tests:** `tests/unit/config/schemas/api.test.js` rewritten cases; existing
  RTE tests (`rteLateInjection.test.js`, `rteCopilotAuth.test.js`,
  `api.test.js`, provider tests) must keep passing unchanged.
- **Dependencies / APIs:** none.

## Non-goals

- No change to how the flag is resolved (env var, `config.yaml`, alias map
  semantics are untouched).
- No change to the `api` tool's runtime credential bypass or provider
  relaxation behavior.
- No schema-factory refactor of `ApiCredentialSchema` (rejected as invasive).