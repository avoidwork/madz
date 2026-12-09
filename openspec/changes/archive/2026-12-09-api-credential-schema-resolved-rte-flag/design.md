# Design

## Context

See proposal.md — Why. The gate at `src/config/schemas/api.js` reads
`process.env.RTE_LATE_INJECTION` directly because the schema is parsed before
the resolved config exists and importing `config.js` from a schema module
would be circular. `loadConfig()` in `src/config/loader.js` already holds the
fully resolved config before it validates: `syncEnv`,
`_resolveEnvRecursively`, and `applyEnvAliasMap` all run before
`validateConfig(resolved)`. Note that issues #2331 and #2319 have since
refactored `loader.js` (schema-aware coercion, env-name resolution) — the
ordering above still holds on current `main`.

## Goals / Non-Goals

**Goals:**

- One source of truth for the RTE late-injection flag: the resolved config.
- The schema gate honors the flag from every source (env var, `config.yaml`,
  `MADZ_ENV_ALIAS_MAP`).
- No import cycle; no circular-import warning at startup.
- Existing consumers and tests keep their current import surface.

**Non-Goals:**

- No change to flag resolution semantics.
- No schema-factory refactor of `ApiCredentialSchema`.

## Decisions

1. **Own module `src/config/rte.js`** (issue's preferred option) over a schema
   factory (invasive, touches every call site) or accepting both sources
   (leaves two sources of truth, does not fix the `config.yaml` path cleanly).
   The module has no schema dependency: it exports `isRteLateInjection()`
   backed by a module-level boolean (default `false`) and an internal
   `_setRteLateInjection(value)` setter. Both `config.js` and
   `schemas/api.js` import it — no cycle.

2. **`config.js` delegates, it does not duplicate.** `isRteLateInjection()`
   in `config.js` returns `rte.js`'s value, keeping the existing export
   surface (`src/tools/api/index.js`, `src/tui/app.js`,
   `src/provider/openai.js`, `src/provider/azure.js`, and
   `tests/unit/config/rteCopilotAuth.test.js` all import from `config.js`).
   `_setResolvedConfig(config)` syncs the `rte.js` value from the config it
   receives (`config?.rteLateInjection === true`), so the many existing tests
   that flip the flag via `_setResolvedConfig({ rteLateInjection: true })`
   keep working and the module value stays consistent with the resolved
   config.

3. **Setter call site in `loadConfig()`.** One line —
   `_setRteLateInjection(resolved.rteLateInjection === true)` — placed after
   `applyEnvAliasMap(resolved)` / `stripNullValues(resolved)` and before
   `validateConfig(resolved)`. At that point `resolved` carries the flag from
   every source, so the gate sees the correct value during
   `ConfigSchema.parse`.

## Risks / Trade-offs

- [Module-level state leaks between tests] → Tests reset via
  `_setRteLateInjection(false)` / `_setResolvedConfig(null)` in
  beforeEach/afterEach; the setter is internal and only called by
  `loader.js`/`config.js`.
- [`_setResolvedConfig(null)` in test teardown leaves a stale `true`] →
  `_setResolvedConfig` syncs unconditionally, so `null` resets the flag to
  `false`.
- [`loadConfig()` cache means the setter runs once] → Acceptable: the flag is
  resolved once per process, same as the rest of the config.