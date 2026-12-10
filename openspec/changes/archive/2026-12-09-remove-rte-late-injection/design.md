# Design

## Context

See proposal.md — Why. The RTE late-injection feature spans five source files: the feature flag in `src/config/config.js` (`rteLateInjection` schema field + `isRteLateInjection()` accessor), and four guard sites that check the flag or `process.env.RTE_LATE_INJECTION` to skip credential enforcement. Two dedicated test files exist (`rteLateInjection.test.js`, `rteCopilotAuth.test.js`) plus RTE cases in `tests/unit/config/schemas/api.test.js`.

## Goals / Non-Goals

**Goals:**
- Delete the feature flag, accessor, and all four guards cleanly.
- Preserve the local-host "not-needed" credential path in `src/provider/openai.js`.
- Leave no dead references in `src/` or `tests/`.

**Non-Goals:**
- No replacement injection mechanism.
- No deprecation shim or warning for `RTE_LATE_INJECTION`.
- No changes to the local-host "not-needed" path.
- CHANGELOG.md history stays as-is.

## Decisions

1. **Delete, don't deprecate.** The issue explicitly rejects keeping injection as a fallback: a fallback that masks misconfigured containers defeats the purpose of enforcing proper Docker usage. The variable is simply ignored after removal.
2. **Remove guards surgically.** Each guard is a single `if` branch; removing the branch restores unconditional behavior. The local-host "not-needed" path in openai.js is a separate condition and stays.
3. **Delete dedicated RTE test files entirely.** `rteLateInjection.test.js` and `rteCopilotAuth.test.js` test only RTE behavior; they have no non-RTE coverage worth preserving. RTE cases in `api.test.js` are removed individually.

## Risks / Trade-offs

- [A deployment actually relied on `RTE_LATE_INJECTION=true`] → Accepted per issue; proper Docker configuration is the single source of truth. Rollback is a git revert.
- [Removing the openai.js guard breaks the local-host path] → The local-host "not-needed" path is a separate condition; verify it remains after guard removal.
- [Over-deleting tests that cover non-RTE behavior] → Only delete dedicated RTE files; remove RTE cases individually from shared test files.

## Migration Plan

1. Land the removal PR (this change).
2. Deployments relying on `RTE_LATE_INJECTION=true` must provide credentials directly.
3. Rollback strategy: `git revert` the merge commit.