# Spec Delta

## ADDED Requirements

### Requirement: Subagent responseFormat validation

Each subagent definition SHALL support an optional `responseFormat` field containing a Zod schema that constrains the subagent's final output. When `responseFormat` is present, the subagent construction pipeline SHALL attach the schema to the subagent's execution context for post-execution validation. When absent, the subagent behaves exactly as before with no validation applied.

#### Scenario: Subagent definition with responseFormat
- **WHEN** a subagent definition in config.yaml includes a `responseFormat` field
- **THEN** the constructed subagent carries the Zod schema in its execution context

#### Scenario: Subagent definition without responseFormat
- **WHEN** a subagent definition in config.yaml does not include a `responseFormat` field
- **THEN** the constructed subagent has no validation schema attached and behaves as before