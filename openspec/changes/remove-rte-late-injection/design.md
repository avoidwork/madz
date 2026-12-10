# Design

## Context

See proposal.md — Why. The RTE late-injection feature is a single boolean flag (`rteLateInjection` / `RTE_LATE_INJECTION`) declared in `ConfigSchema` (`src/config/config.js`) with an `isRteLateInjection()` accessor, plus five guard sites that consult it: `ApiCredentialSchema.superRefine` (env-var check), `createChatModel` (placeholder apiKey), the TUI Copilot 401 re-auth effect, `getCopilotAuthPrompt()` in `index.js`, and the `api` tool's credential-resolution wrapper. `KNOWN_SECTIONS` in `src/config/loader.js` derives from the schema shape, so removing the field automatically removes env-var sync support.

## Goals / Non-Goals

**Goals:**
- Remove every RTE code path, flag, config key, guard, and test in one atomic change so no dangling references or unused imports remain.
- Keep non-RTE behavior byte-identical: local-host `"not-needed"` placeholder, Copilot placeholder/custom fetch, credential resolution and host-permission checks.
- Keep live OpenSpec specs consistent with the code; leave CHANGELOG and archived changes untouched.

**Non-Goals:**
- Companion issue #2337 (env variable mapping removal).
- Changing coverage thresholds or test infrastructure.

## Decisions

1. **Remove the `index.js` guard even though the issue audit omits it.** `getCopilotAuthPrompt()` dynamically imports `isRteLateInjection`; once the export is deleted, that import throws at runtime. Removing the guard is the only coherent option — keeping it would require re-exporting a dead accessor.
2. **Delete the two dedicated RTE test files rather than repurposing them.** Both files exist solely to assert RTE behavior (`rteLateInjection.test.js` tests flag resolution; `rteCopilotAuth.test.js` tests the Copilot short-circuit). Their non-RTE assertions (credential rejection, placeholder apiKey) are preserved by repurposing cases in `tests/unit/config/schemas/api.test.js` and `tests/unit/provider/openai.test.js`.
3. **Unwrap, don't delete, the `api` tool credential block.** The `if (!isRteLateInjection())` wrapper in `src/tools/api/index.js` is removed and its body dedented so credential resolution and host-permission checks always run — logic identical to the pre-feature behavior.
4. **Spec deltas use REMOVED requirements with Reason/Migration.** The `rte-late-injection` capability is deleted wholesale; `config-system`, `api-tool`, and `openai-provider-credentials` lose only their RTE requirements/scenarios. `openai-provider-credentials` uses MODIFIED (full updated content) because only one scenario of an existing requirement changes.

## Risks / Trade-offs

- [Deployments relying on RTE injection break] → Intended per the issue: proper Docker configuration is now mandatory; the flag was opt-in and defaulted to `false`.
- [Deleting test blocks drops coverage below thresholds] → Repurposed non-RTE cases keep the placeholder/credential paths covered; `npm run coverage` is run before finishing.
- [`config.yaml` key removal could surprise users with the key still present] → The config loader tolerates unknown keys via `KNOWN_SECTIONS` filtering; worst case the key is ignored.
- [Stale `RTE_LATE_INJECTION` env var in existing containers] → `syncEnv` filters it out once the key leaves `KNOWN_SECTIONS`; no crash path.

## Migration Plan

Single deploy. Rollback = revert the PR. No data migration; the flag defaulted to `false` so default deployments see zero behavior change.