# Spec Delta

## MODIFIED Requirements

### Requirement: Bedrock provider configuration
The system SHALL support a `bedrock` provider type in the config schema that does not require a static `credentials.apiKey`. The `BedrockProviderConfigSchema` SHALL include an `enabled` boolean field defaulting to `true`, a `model` field, a `region` field, an optional `base_url` field holding an `https` or `http` URL, an optional `applicationInferenceProfile`, `temperature`, `maxTokens`, `contextWindow`, and `rateLimit`, and SHALL NOT include a `credentials` block.

#### Scenario: Valid Bedrock provider config
- **WHEN** a config declares `providers.bedrock` with `type: "bedrock"`, a `model`, and a `region`
- **THEN** the config validates successfully

#### Scenario: Missing model
- **WHEN** a `bedrock` provider is declared without a `model`
- **THEN** config validation fails with a clear error

#### Scenario: Missing region
- **WHEN** a `bedrock` provider is declared without a `region`
- **THEN** config validation fails with a clear error

#### Scenario: Bedrock enabled defaults to true
- **WHEN** a `bedrock` provider config is validated without an `enabled` field
- **THEN** the schema applies the default value of `true`

#### Scenario: Bedrock can be disabled
- **WHEN** a `bedrock` provider config sets `enabled: false`
- **THEN** the schema validates successfully and preserves `false`

#### Scenario: No credentials block
- **WHEN** a `bedrock` provider config is validated
- **THEN** the schema does not require or accept a `credentials` block (secrets come from env or the AWS credential chain)

#### Scenario: Application inference profile ARN accepted
- **WHEN** a `bedrock` provider config specifies an `applicationInferenceProfile` ARN
- **THEN** the schema validates successfully

#### Scenario: base_url accepted
- **WHEN** a `bedrock` provider config specifies an `https` `base_url`
- **THEN** the schema validates successfully and preserves the value

#### Scenario: base_url is optional
- **WHEN** a `bedrock` provider config omits `base_url`
- **THEN** the schema validates successfully

#### Scenario: Non-HTTP base_url scheme rejected
- **WHEN** a `bedrock` provider config specifies a `base_url` using a scheme other than `https` or `http`
- **THEN** the schema rejects the value with a validation error

### Requirement: Bedrock provider factory builds ChatBedrockConverse
The system SHALL provide a factory that builds a `ChatBedrockConverse` instance for `type: "bedrock"` when no `base_url` is configured, and an OpenAI-compatible chat client pointed at that URL when `base_url` is set. In both cases it resolves authentication in precedence order: `AWS_BEARER_TOKEN_BEDROCK`, then the `BEDROCK_AWS_ACCESS_KEY_ID` / `BEDROCK_AWS_SECRET_ACCESS_KEY` pair (with optional `BEDROCK_AWS_SESSION_TOKEN`), then the default AWS credential provider chain.

#### Scenario: Factory returns ChatBedrockConverse
- **WHEN** `createBedrockChatModel` is called with a valid `bedrock` config and the required env vars are set
- **THEN** it returns a `ChatBedrockConverse` instance

#### Scenario: Factory returns an OpenAI-compatible client when base_url is set
- **WHEN** `createBedrockChatModel` is called with a valid `bedrock` config whose `base_url` is set
- **THEN** it returns an OpenAI-compatible chat client configured with that base URL

#### Scenario: Bearer token takes precedence
- **WHEN** `AWS_BEARER_TOKEN_BEDROCK` is set
- **THEN** the factory uses it as the bearer token for authentication

#### Scenario: Static credentials used when no bearer token
- **WHEN** `AWS_BEARER_TOKEN_BEDROCK` is unset but `BEDROCK_AWS_ACCESS_KEY_ID` and `BEDROCK_AWS_SECRET_ACCESS_KEY` are set
- **THEN** the factory uses the static credentials

#### Scenario: Session token passed through
- **WHEN** `BEDROCK_AWS_SESSION_TOKEN` is set alongside the key pair
- **THEN** the factory passes the session token through

#### Scenario: Default credential chain used when nothing set
- **WHEN** neither `AWS_BEARER_TOKEN_BEDROCK` nor the `BEDROCK_AWS_*` key pair is set
- **THEN** the factory omits explicit `credentials` and lets the AWS SDK resolve them via the default credential provider chain

#### Scenario: Region resolved from BEDROCK_AWS_REGION
- **WHEN** `BEDROCK_AWS_REGION` is set
- **THEN** the factory uses it as the region

#### Scenario: Region falls back to AWS_REGION
- **WHEN** `BEDROCK_AWS_REGION` is unset but `AWS_REGION` is set
- **THEN** the factory uses `AWS_REGION` as the region

#### Scenario: Missing region throws a clear error
- **WHEN** neither `BEDROCK_AWS_REGION` nor `AWS_REGION` is set
- **THEN** the factory throws an error naming the missing region variable

#### Scenario: Gateway path requires a region too
- **WHEN** `createBedrockChatModel` is called with a `base_url` set but neither `BEDROCK_AWS_REGION` nor `AWS_REGION` is set
- **THEN** the factory throws an error naming the missing region variable