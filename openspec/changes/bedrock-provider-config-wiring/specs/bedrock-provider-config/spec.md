# Spec Delta

## Purpose

Makes the AWS Bedrock provider reachable at runtime by declaring a disabled-by-default `bedrock:` provider stub in `config.yaml`, giving it an optional `base_url` that addresses the AWS Bedrock Access Gateway, and letting environment variables materialize the provider block.

## ADDED Requirements

### Requirement: Bedrock provider stub is declared in config.yaml

The system SHALL declare a `bedrock:` block in the `providers:` section of `config.yaml`, placed alphabetically between `azure:` and `copilot:`, mirroring the shape of the existing `azure:` and `copilot:` stubs. The block SHALL set `enabled: false` so the provider is disabled by default, and SHALL include `type`, `model`, `region`, `base_url`, `temperature`, `maxTokens`, `contextWindow`, and a `rateLimit` sub-block.

#### Scenario: Bedrock stub is present in config.yaml

- **WHEN** `config.yaml` is loaded
- **THEN** `config.providers.bedrock` is present and validates against the provider schema

#### Scenario: Bedrock stub is disabled by default

- **WHEN** `config.yaml` is loaded without any Bedrock environment variables set
- **THEN** `config.providers.bedrock.enabled` is `false`

#### Scenario: Bedrock stub does not become the active provider

- **WHEN** `config.yaml` is loaded with the Bedrock stub disabled and the OpenAI provider enabled
- **THEN** the active provider is `openai`, not `bedrock`

#### Scenario: Bedrock stub carries no credentials

- **WHEN** the `bedrock:` block in `config.yaml` is inspected
- **THEN** it contains no `credentials` field and no AWS access key, secret key, session token, or bearer token

#### Scenario: Bedrock stub mirrors the existing stub shape

- **WHEN** the `bedrock:` block is compared with the `azure:` and `copilot:` blocks
- **THEN** it uses the same key ordering style and the same `rateLimit` sub-block keys (`maxConcurrency`, `maxRetries`, `maxTokensMinute`)

### Requirement: Bedrock provider stub accepts an optional base_url

The `BedrockProviderConfigSchema` SHALL accept an optional `base_url` field holding an `https` or `http` URL, so a Bedrock provider can address the AWS Bedrock Access Gateway. The field SHALL be absent from the schema's required set, and any other URL scheme SHALL be rejected.

#### Scenario: base_url is accepted

- **WHEN** a `bedrock` provider config specifies an `https` `base_url`
- **THEN** the schema validates successfully and preserves the value

#### Scenario: base_url is optional

- **WHEN** a `bedrock` provider config omits `base_url`
- **THEN** the schema validates successfully

#### Scenario: Non-HTTP scheme is rejected

- **WHEN** a `bedrock` provider config specifies a `base_url` using a scheme other than `https` or `http`
- **THEN** the schema rejects the value with a validation error

#### Scenario: Malformed base_url is rejected

- **WHEN** a `bedrock` provider config specifies a `base_url` that is not a well-formed URL
- **THEN** the schema rejects the value with a validation error

### Requirement: Bedrock factory routes through the gateway when base_url is set

When a Bedrock provider config sets `base_url`, the Bedrock model factory SHALL build an OpenAI-compatible chat client pointed at that URL instead of the native Bedrock Converse client. When `base_url` is unset, the factory SHALL build the native Bedrock Converse client, unchanged.

#### Scenario: base_url routes to the OpenAI-compatible client

- **WHEN** `createBedrockChatModel` is called with a config whose `base_url` is set
- **THEN** it returns an OpenAI-compatible chat client configured with that base URL

#### Scenario: Unset base_url keeps the native client

- **WHEN** `createBedrockChatModel` is called with a config whose `base_url` is unset
- **THEN** it returns a native Bedrock Converse client

#### Scenario: Gateway path still requires a region

- **WHEN** `createBedrockChatModel` is called with a `base_url` set but neither `BEDROCK_AWS_REGION` nor `AWS_REGION` is set
- **THEN** it throws an error naming the missing region variable

#### Scenario: Gateway path does not read credentials from config

- **WHEN** `createBedrockChatModel` is called with a `base_url` set
- **THEN** it reads authentication only from the environment and never from the provider config

### Requirement: Provider blocks are materialized from environment variables

The provider config schema SHALL enumerate the known providers so the schema-driven reverse map emits provider entries, allowing the environment-variable synchronization step to materialize a provider block that `config.yaml` does not define. The schema SHALL continue to accept provider keys it does not enumerate.

#### Scenario: Bedrock provider is materialized from env vars

- **WHEN** `BEDROCK_ENABLED=true`, `BEDROCK_MODEL`, and `BEDROCK_AWS_REGION` are set and the config is loaded
- **THEN** `config.providers.bedrock` is present with `enabled` `true` and the supplied model and region

#### Scenario: Materialization does not override existing YAML keys

- **WHEN** a provider key is already present in `config.yaml` and a matching environment variable is set
- **THEN** the value from `config.yaml` is preserved

#### Scenario: Unknown provider keys are still accepted

- **WHEN** a user's `config.yaml` declares a provider key the schema does not enumerate
- **THEN** the config validates successfully

#### Scenario: Unrelated env vars are ignored

- **WHEN** environment variables with prefixes that match no config section are present
- **THEN** the loaded config contains no entries derived from them