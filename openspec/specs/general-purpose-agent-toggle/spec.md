# general-purpose-agent-toggle Specification

## Purpose

Config-driven opt-in toggle for the deepagents auto-injected `general-purpose` catch-all subagent, allowing operators to enable or disable the unbounded fallback agent through configuration.

## Requirements

### Requirement: Config Field

The system SHALL provide an `agent.generalPurposeAgent` boolean configuration field in `config.yaml`, validated by a Zod schema in `src/config/schemas/agent.js`. The field SHALL default to `false`.

#### Scenario: Field absent from config
- **WHEN** `agent.generalPurposeAgent` is not present in `config.yaml`
- **THEN** the resolved config value SHALL be `false`

#### Scenario: Field explicitly set to true
- **WHEN** `agent.generalPurposeAgent` is set to `true` in `config.yaml`
- **THEN** the resolved config value SHALL be `true`

### Requirement: Wire to createDeepAgent

The system SHALL pass the resolved `config.agent.generalPurposeAgent` value as the `generalPurposeAgent` option to the `createDeepAgent` call in `src/agent/deepAgents.js`. When `false` or absent, the catch-all subagent SHALL NOT be injected. When `true`, it SHALL be injected.

#### Scenario: Toggle false (default)
- **WHEN** `config.agent.generalPurposeAgent` is `false`
- **THEN** `createDeepAgent` SHALL receive `generalPurposeAgent: false` and no catch-all subagent is injected

#### Scenario: Toggle true
- **WHEN** `config.agent.generalPurposeAgent` is `true`
- **THEN** `createDeepAgent` SHALL receive `generalPurposeAgent: true` and the catch-all subagent is injected

### Requirement: Safe Fallback

The system SHALL use a nullish coalescing fallback (`?? false`) when reading the config value, ensuring that a malformed or missing config section does not cause an error or unintended injection.

#### Scenario: Config agent section missing
- **WHEN** `config.agent` is `undefined` or `null`
- **THEN** the system SHALL default to `false` without throwing
