# Spec Delta

## REMOVED Requirements

### Requirement: Bedrock provider is dispatched from createChatModel

**Reason**: AWS Bedrock is a completely separate provider from OpenAI. It has no relationship to `@langchain/openai` or the OpenAI-compatible API, so it must not be dispatched from the OpenAI factory.

**Migration**: Bedrock is wired through its own factory and provider path. An active `bedrock` provider is created via `createBedrockChatModel` through the Bedrock provider path, not from `createChatModel()` in `openai.js`.

## ADDED Requirements

### Requirement: Bedrock provider is a fully independent provider

The system SHALL treat AWS Bedrock as a completely separate provider from OpenAI. The Bedrock provider SHALL be wired through its own factory and provider path, and SHALL NOT be dispatched from `createChatModel()` in `openai.js`. The orchestrator and subagents get the correct Bedrock model through the Bedrock provider path without touching call sites.

#### Scenario: createChatModel does not dispatch Bedrock

- **WHEN** `createChatModel` is called with a config whose `type` is `"bedrock"`
- **THEN** it does not return a Bedrock model from the OpenAI factory path

#### Scenario: Bedrock is wired through its own factory

- **WHEN** the active provider type is `"bedrock"`
- **THEN** the Bedrock model is created by `createBedrockChatModel` via the Bedrock provider path

#### Scenario: createChatModel preserves OpenAI behavior

- **WHEN** `createChatModel` is called with a config whose `type` is `"openai"`
- **THEN** it returns a `ChatOpenAI` instance

#### Scenario: createChatModel preserves Copilot behavior

- **WHEN** `createChatModel` is called with a config whose `type` is `"github-copilot"`
- **THEN** it returns a `ChatOpenAI` instance with the Copilot fetch interceptor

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
