# Proposal

## Why

When madz runs inside a properly configured Docker container, the runtime environment is already correct — injecting RTE values at startup is redundant machinery. The `RTE_LATE_INJECTION` mode adds a startup-time mutation path that is hard to reason about and test, duplicates what Docker already provides, and enlarges the attack/misconfiguration surface of the runtime.

## What Changes

- **BREAKING** Remove the RTE late-injection feature: the `RTE_LATE_INJECTION` environment variable, the `rteLateInjection` config key, and all credential-bypass guards are deleted entirely.
- Remove `rteLateInjection` from the config schema and `isRteLateInjection()` from `src/config/config.js`.
- Remove the RTE guard in `src/config/schemas/api.js` (credential enforcement short-circuit).
- Remove the RTE guard in `src/provider/openai.js` (placeholder apiKey bypass; keep the local-host "not-needed" path).
- Remove the RTE guard in `src/tui/app.js` (Copilot 401 re-auth skip).
- Remove the RTE guard in `src/tools/api/index.js` (credential resolution and host-permission skip).
- Delete `tests/unit/config/rteLateInjection.test.js` and `tests/unit/config/rteCopilotAuth.test.js`.
- Remove RTE cases from `tests/unit/config/schemas/api.test.js`.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `rte-late-injection`: the entire capability is removed — all requirements (configurable flag, relaxed provider credentials, api tool bypass, schema-level enforcement gate) are deleted.
- `config-system`: the "Config schema declares the rteLateInjection flag" requirement is removed.
- `openai-provider-credentials`: the "Existing credential paths are preserved" requirement's RTE scenario is removed; other scenarios unchanged.
- `api-tool`: the "api tool bypasses credential resolution under late injection" requirement is removed.

## Impact

- **Code:** `src/config/config.js`, `src/config/schemas/api.js`, `src/provider/openai.js`, `src/tui/app.js`, `src/tools/api/index.js` (removal of RTE guards and the feature flag).
- **Tests:** `tests/unit/config/rteLateInjection.test.js`, `tests/unit/config/rteCopilotAuth.test.js` (deleted); `tests/unit/config/schemas/api.test.js` (RTE cases removed).
- **APIs:** the exported symbol `isRteLateInjection` no longer exists; no other module imports it after guard removal.
- **Deployments:** existing deployments using proper Docker configuration are unaffected; deployments relying on `RTE_LATE_INJECTION=true` must configure credentials directly.

## Non-goals

- No replacement injection mechanism is added — proper Docker configuration is the single source of truth.
- No changes to the local-host "not-needed" credential path in `src/provider/openai.js`.
- No deprecation shim or warning for `RTE_LATE_INJECTION` — the variable is simply ignored after removal.
- CHANGELOG.md history stays as-is.