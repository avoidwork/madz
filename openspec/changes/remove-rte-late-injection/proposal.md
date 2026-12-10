# Proposal

## Why

RTE (runtime environment) late injection patches environment/runtime values into the process after launch and defers auth decoration to the RTE at the transport layer. When madz runs inside a properly configured Docker container, the environment is already correct — the injection machinery is redundant, hard to reason about, and widens the misconfiguration surface. A fallback that masks misconfigured containers defeats the purpose of enforcing proper Docker usage, so the feature is removed rather than kept as a fallback (issue #2338).

## What Changes

- **BREAKING** Remove the `rteLateInjection` config flag (`ConfigSchema` field in `src/config/config.js`), the `isRteLateInjection()` accessor, and the `rteLateInjection` key in `config.yaml`. The `RTE_LATE_INJECTION` env var is no longer recognized.
- Remove the RTE short-circuit in `ApiCredentialSchema` (`src/config/schemas/api.js`) — credential-presence enforcement is now unconditional.
- Remove the `"rte-late-injection"` placeholder apiKey branch in `createChatModel` (`src/provider/openai.js`); the local-host `"not-needed"` placeholder path is unchanged.
- Remove the RTE guard skipping the Copilot 401 re-auth/device flow (`src/tui/app.js`) and the RTE short-circuit in `getCopilotAuthPrompt()` (`index.js`).
- Remove the RTE guard skipping credential resolution and host-permission checks in the `api` tool (`src/tools/api/index.js`).
- Delete the dedicated RTE test files and remove RTE cases from the api schema, api tool, openai provider, and api integration tests, preserving non-RTE coverage.
- Remove the `rte-late-injection` capability spec and the RTE requirements/scenarios from the `config-system`, `api-tool`, and `openai-provider-credentials` specs. CHANGELOG history and archived OpenSpec changes stay untouched.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `rte-late-injection`: capability removed entirely — all requirements (flag resolution, credential relaxation, api-tool bypass, Copilot auth short-circuit) are removed.
- `config-system`: the "Config schema declares the rteLateInjection flag" requirement is removed.
- `api-tool`: the "api tool bypasses credential resolution under late injection" requirement is removed.
- `openai-provider-credentials`: the RTE placeholder scenario is removed from "Existing credential paths are preserved"; all other requirements are unchanged.

## Non-goals

- No changes to CHANGELOG.md history or `openspec/changes/archive/` (historical record).
- No changes to the local OpenAI-compatible host `"not-needed"` placeholder behavior.
- No changes to Copilot placeholder/custom-fetch behavior beyond removing the RTE guard.
- Companion issue #2337 (env variable mapping removal) is out of scope.

## Impact

- **Code:** `src/config/config.js`, `src/config/schemas/api.js`, `src/provider/openai.js`, `src/tui/app.js`, `src/tools/api/index.js`, `index.js`, `config.yaml`.
- **Tests:** delete `tests/unit/config/rteLateInjection.test.js`, `tests/unit/config/rteCopilotAuth.test.js`; edit `tests/unit/config/schemas/api.test.js`, `tests/unit/api.test.js`, `tests/unit/provider/openai.test.js`, `tests/integration/api.test.js`.
- **Specs:** `openspec/specs/rte-late-injection/` removed; deltas for `config-system`, `api-tool`, `openai-provider-credentials`.
- **Behavior:** deployments relying on RTE late injection must use proper Docker configuration; credential enforcement becomes unconditional.