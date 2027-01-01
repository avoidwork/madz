# Spec Delta

## MODIFIED Requirements

### Requirement: Agent memory configuration section

The system SHALL provide an `agent.memory` configuration section with four fields: `enabled` (boolean, default `true`), `namespace` (enum of `"thread"`, `"assistant"`, `"static"`, default `"thread"`), `storePath` (optional string), and `readOnlyNamespaces` (record of string to `{ readOnly: boolean }`, default `{}`). The section SHALL be validated by the config schema and flow through `loadConfig()` so `config.agent.memory` is always present with defaults applied. Values SHALL be overridable via environment variables using the schema-driven env mapping.

#### Scenario: Configuration with read-only namespaces
- **WHEN** `agent.memory.readOnlyNamespaces` is set to `{ "shared": { "readOnly": true } }`
- **THEN** the resolved config SHALL include the read-only namespace configuration

#### Scenario: Default configuration
- **WHEN** `agent.memory.readOnlyNamespaces` is not specified
- **THEN** the resolved config SHALL default to an empty object `{}`