# openai-provider-credentials Specification

## Purpose

Defines how the default openai provider handles the presence or absence of `credentials.apiKey`, including support for local OpenAI-compatible hosts that do not require authentication.

## Requirements

### Requirement: apiKey is optional for the default openai provider

The system SHALL construct a chat model for the default `openai` provider type without requiring `credentials.apiKey`. When apiKey is absent or empty, the factory SHALL pass a non-secret placeholder apiKey to the SDK so its credential check passes, and SHALL NOT throw.

#### Scenario: Local host without an API key
- **WHEN** the provider is configured as `openai` with a `base_url` pointing at a local vLLM or Ollama server and no `credentials.apiKey`
- **THEN** `createChatModel` returns a model instance with a placeholder apiKey and does not throw

#### Scenario: Empty-string apiKey
- **WHEN** `credentials.apiKey` is an empty string
- **THEN** the factory treats it as absent and uses the placeholder

### Requirement: Explicit apiKey passes through unchanged

The system SHALL pass an explicitly configured `credentials.apiKey` through to the model client unchanged.

#### Scenario: apiKey configured
- **WHEN** `credentials.apiKey` is a non-empty string
- **THEN** the model client uses that exact value as its apiKey

### Requirement: Existing credential paths are preserved

The system SHALL NOT change the credential behavior of the Copilot, Azure, Bedrock, or RTE late-injection paths.

#### Scenario: RTE late injection
- **WHEN** RTE late injection is active and apiKey is absent
- **THEN** the existing `rte-late-injection` placeholder behavior is unchanged

#### Scenario: Copilot provider
- **WHEN** the provider type is `github-copilot`
- **THEN** the Copilot placeholder and custom fetch behavior is unchanged
