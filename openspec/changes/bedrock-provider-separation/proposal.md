# Proposal

## Why

AWS Bedrock is a completely separate provider from OpenAI. It has no relationship to `@langchain/openai` or the OpenAI-compatible API. Today the codebase mingles Bedrock with `openai.js`: `createChatModel()` dispatches to the Bedrock factory, and Bedrock, Azure, the token-budget middleware, and the TUI all import provider-agnostic helpers (`getSharedTokenBudget`, `getRetryDelayMs`, `DEFAULT_RETRY_AFTER_MS`) from `openai.js`. This mingling is the root cause of the ambiguity in issue 2272 — it implies Bedrock is a variant of OpenAI when it is not.

## What Changes

- **BREAKING (provider wiring)**: `createChatModel()` in `src/provider/openai.js` no longer dispatches `type: "bedrock"` to the Bedrock factory. Bedrock is wired through its own factory and provider path.
- **New `src/provider/shared.js`**: the provider-neutral home for `getSharedTokenBudget`, `resetTokenBudget`, `getRetryDelayMs`, and `DEFAULT_RETRY_AFTER_MS`. These are moved out of `openai.js`.
- `src/provider/bedrock.js` and `src/provider/azure.js` import shared infrastructure from `shared.js`, not from `openai.js`.
- `src/provider/tokenBudgetMiddleware.js` and `src/tui/inputArea.js` import shared helpers from `shared.js`, not from `openai.js`.
- `ProvidersSchema` is wired so `buildReverseMap()` emits `PROVIDERS.*` entries and `syncEnv()` can materialize a `bedrock` provider block from environment variables.
- A disabled-by-default `bedrock:` stub is added to `config.yaml` (after `azure:`, before `copilot:`).
- Docs updated in `docs/GETTING_STARTED.md` and `docs/FEATURES.md`.

## Capabilities

### New Capabilities

- `provider-shared-infrastructure`: The provider-neutral shared module (`src/provider/shared.js`) that owns the shared token budget and retry-delay helpers, so no provider imports provider-agnostic infrastructure from another provider's module.

### Modified Capabilities

- `aws-bedrock-provider`: The requirement "Bedrock provider is dispatched from createChatModel" is replaced by a requirement that Bedrock is a fully independent provider wired through its own factory and provider path, never dispatched from the OpenAI factory. A new requirement is added for env-var materialization via `syncEnv()`.

## Impact

- **Code**: `src/provider/openai.js`, `src/provider/bedrock.js`, `src/provider/azure.js`, `src/provider/shared.js` (new), `src/provider/tokenBudgetMiddleware.js`, `src/tui/inputArea.js`, `src/config/schemas/providers.js`, `src/config/loader.js`, `config.yaml`.
- **Tests**: `tests/unit/provider/*`, `tests/unit/config/*`, `tests/integration/provider/*`.
- **Docs**: `docs/GETTING_STARTED.md`, `docs/FEATURES.md`.
- **Dependencies**: none new.

## Non-goals

- No change to OpenAI, Copilot, or Azure provider behavior beyond the import relocation.
- No change to the Bedrock authentication precedence or model factory internals.
- No new credential fields in `config.yaml`.
