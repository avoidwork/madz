# Design

## Context

See proposal.md — Why. The alias-map layer lives entirely in `src/config/loader.js`: the `ENV_ALIAS_MAP_VAR` constant (value `MADZ_ENV_ALIAS_MAP`), `readEnvAliasMap()` (base64/JSON decode + strict validation), and `applyEnvAliasMap()` (applies the map as the final config-structure step in `loadConfig()`). The direct env→config resolution path — `syncEnv()` and `_resolveEnvRecursively()` — is a separate mechanism that stays untouched.

## Goals / Non-Goals

**Goals:**
- Delete the alias-map layer cleanly: constant, both functions, and the call site.
- Keep direct env passthrough (`syncEnv` / `_resolveEnvRecursively`) behaviorally identical.
- Leave no dead references in `src/`, `tests/`, or `docs/`.

**Non-Goals:**
- No replacement remapping mechanism.
- No deprecation shim or warning for `MADZ_ENV_ALIAS_MAP`.
- No changes to `DROPPED_KEYS`, the schema-driven reverse map, or `decodeBase64Json()` (still used by other paths if present).

## Decisions

1. **Delete, don't deprecate.** The issue explicitly rejects keeping the feature with a deprecation path: dead configuration paths rot and confuse operators. The variable is simply ignored after removal. Alternative (deprecate + warn) rejected per issue.
2. **Surgical removal in the loader.** Only the four alias-map pieces go; `syncEnv()` and `_resolveEnvRecursively()` are a different mechanism and are not touched. Alternative (rewriting the resolution pipeline) rejected as out of scope and risky.
3. **Delete alias-map test cases, keep everything else.** Unit tests for `readEnvAliasMap`/`applyEnvAliasMap` and the integration `applyEnvAliasMap` block are deleted; all other tests (including direct env passthrough coverage) stay. Alternative (rewriting tests to assert passthrough) unnecessary — passthrough is already covered.

## Risks / Trade-offs

- [A deployment actually relied on `MADZ_ENV_ALIAS_MAP`] → Accepted per issue; proper Docker env configuration is the single source of truth. Rollback is a git revert.
- [Over-deletion of shared helpers] → Verify `decodeBase64Json()` and reverse-map cache usage before deleting; grep for orphaned references after removal.
- [Broken markdown table in docs] → Verify surrounding table/code block renders intact after row removal.

## Migration Plan

1. Land the removal PR (this change).
2. Deployments relying on `MADZ_ENV_ALIAS_MAP` must pass env vars through directly (compose `environment`/`env_file`, `--env-file`, or runtime).
3. Rollback strategy: `git revert` the merge commit.