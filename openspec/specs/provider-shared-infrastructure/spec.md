# provider-shared-infrastructure Specification

## Purpose

Provides a provider-neutral home for the shared token budget and retry-delay helpers so that no LLM provider module imports provider-agnostic infrastructure from another provider's module.

## Requirements

### Requirement: Provider-agnostic helpers live in a shared module

The system SHALL provide a provider-neutral module `src/provider/shared.js` that owns the shared token budget (`getSharedTokenBudget`, `resetTokenBudget`) and the retry-delay helpers (`getRetryDelayMs`, `DEFAULT_RETRY_AFTER_MS`). No provider module — Bedrock, Azure, OpenAI, or Copilot — SHALL import provider-agnostic infrastructure from another provider's module.

#### Scenario: Shared helpers are exported from shared.js

- **WHEN** `src/provider/shared.js` is imported
- **THEN** it exports `getSharedTokenBudget`, `resetTokenBudget`, `getRetryDelayMs`, and `DEFAULT_RETRY_AFTER_MS`

#### Scenario: Bedrock imports shared helpers from shared.js

- **WHEN** `src/provider/bedrock.js` is loaded
- **THEN** it imports `getSharedTokenBudget` from `shared.js`, not from `openai.js`

#### Scenario: Azure imports shared helpers from shared.js

- **WHEN** `src/provider/azure.js` is loaded
- **THEN** it imports `getSharedTokenBudget` from `shared.js`, not from `openai.js`

#### Scenario: Middleware imports shared helpers from shared.js

- **WHEN** `src/provider/tokenBudgetMiddleware.js` is loaded
- **THEN** it imports `getSharedTokenBudget`, `getRetryDelayMs`, and `DEFAULT_RETRY_AFTER_MS` from `shared.js`, not from `openai.js`

#### Scenario: TUI imports shared helpers from shared.js

- **WHEN** `src/tui/inputArea.js` is loaded
- **THEN** it imports `getSharedTokenBudget` from `shared.js`, not from `openai.js`

#### Scenario: openai.js no longer hosts the shared helpers

- **WHEN** `src/provider/openai.js` is loaded
- **THEN** it does not export `getSharedTokenBudget`, `resetTokenBudget`, `getRetryDelayMs`, or `DEFAULT_RETRY_AFTER_MS`

### Requirement: Bedrock is a fully independent provider

The system SHALL treat AWS Bedrock as a completely separate provider from OpenAI. The Bedrock provider SHALL be wired through its own factory and provider path, and SHALL NOT be dispatched from `createChatModel()` in `openai.js`.

#### Scenario: createChatModel does not dispatch Bedrock

- **WHEN** `createChatModel` is called with a config whose `type` is `"bedrock"`
- **THEN** it does not return a Bedrock model from the OpenAI factory path

#### Scenario: Bedrock is wired through its own factory

- **WHEN** the active provider type is `"bedrock"`
- **THEN** the Bedrock model is created by `createBedrockChatModel` via the Bedrock provider path

#### Scenario: OpenAI behavior is preserved

- **WHEN** `createChatModel` is called with a config whose `type` is `"openai"`
- **THEN** it returns a `ChatOpenAI` instance

### Requirement: Bedrock provider materializes from environment variables

The system SHALL wire `ProvidersSchema` so that `buildReverseMap()` emits `PROVIDERS.*` entries and `syncEnv()` can materialize a `bedrock` provider block from environment variables.

#### Scenario: BEDROCK_ENABLED materializes the provider

- **WHEN** `BEDROCK_ENABLED=true` is set in the environment
- **THEN** `syncEnv()` materializes a `providers.bedrock` block with `enabled: true`

#### Scenario: BEDROCK_MODEL materializes the model

- **WHEN** `BEDROCK_MODEL=us.anthropic.claude-sonnet-4-6` is set in the environment
- **THEN** `syncEnv()` materializes `providers.bedrock.model` with that value

#### Scenario: BEDROCK_AWS_REGION materializes the region

- **WHEN** `BEDROCK_AWS_REGION=us-east-1` is set in the environment
- **THEN** `syncEnv()` materializes `providers.bedrock.region` with that value
