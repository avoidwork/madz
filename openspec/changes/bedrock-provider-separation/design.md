# Design

## Context

See proposal.md - Why. The provider layer currently mingles Bedrock with OpenAI: `createChatModel()` in `src/provider/openai.js` dispatches `type: "bedrock"` to `createBedrockChatModel`, and the provider-agnostic shared token budget and retry-delay helpers live in `openai.js`, imported by `bedrock.js`, `azure.js`, `tokenBudgetMiddleware.js`, and `tui/inputArea.js`.

## Goals / Non-Goals

**Goals**

- Extract provider-agnostic helpers into `src/provider/shared.js`.
- Make Bedrock a fully independent provider, not dispatched from the OpenAI factory.
- Wire `ProvidersSchema` so `syncEnv()` can materialize a `bedrock` provider block from env vars.

**Non-Goals**

- No change to OpenAI, Copilot, or Azure provider behavior beyond the import relocation.
- No change to Bedrock authentication precedence or model factory internals.
- No new credential fields in `config.yaml`.

## Decisions

### 1. Create `src/provider/shared.js` as the provider-neutral home

The shared token budget (`getSharedTokenBudget`, `resetTokenBudget`) and retry-delay helpers (`getRetryDelayMs`, `DEFAULT_RETRY_AFTER_MS`) are provider-agnostic. They are moved from `openai.js` into a new `src/provider/shared.js`. `openai.js` re-exports them for backward compatibility during the transition, then the re-export is removed once all consumers import from `shared.js`.

- **Alternative considered**: keep them in `openai.js`. Rejected because it forces Bedrock, Azure, the middleware, and the TUI to import from the OpenAI module, which is the root cause of the ambiguity.

### 2. Bedrock is not dispatched from `createChatModel`

The `type === "bedrock"` branch in `createChatModel()` is removed. Bedrock is wired through its own factory and provider path. The orchestrator (`deepAgents.js`) already resolves the active provider config and calls `createInstrumentedChatModel`, which delegates to `createChatModel`. To keep Bedrock reachable without dispatching from the OpenAI factory, the provider selection path is updated so that a `bedrock` active provider is created via `createBedrockChatModel` directly.

- **Alternative considered**: keep the dispatch in `createChatModel`. Rejected because it implies Bedrock is a variant of OpenAI.

### 3. Wire `ProvidersSchema` for env-var materialization

`ProvidersSchema` is currently `z.object({}).passthrough()`, which produces zero `PROVIDERS.*` entries in `buildReverseMap()`. The schema is extended so `buildReverseMap()` emits `PROVIDERS.*` entries and `syncEnv()` can materialize a `bedrock` provider block from `BEDROCK_ENABLED`, `BEDROCK_MODEL`, and `BEDROCK_AWS_REGION`.

## Risks / Trade-offs

- [Consumers of `openai.js` shared helpers break during transition] → Re-export from `openai.js` for backward compatibility, then update all consumers to import from `shared.js`.
- [Removing the Bedrock dispatch could orphan the Bedrock path] → Verify `deepAgents.js` provider selection creates the Bedrock model via its own factory.

## Migration Plan

1. Create `src/provider/shared.js` with the moved helpers.
2. Update `bedrock.js`, `azure.js`, `tokenBudgetMiddleware.js`, `tui/inputArea.js` to import from `shared.js`.
3. Remove the Bedrock dispatch from `createChatModel()` and wire Bedrock through its own provider path.
4. Wire `ProvidersSchema` for env-var materialization.
5. Add the `bedrock:` stub to `config.yaml`.
6. Update docs and tests.

## Open Questions

None.
