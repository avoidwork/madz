# Spec Delta

## MODIFIED Requirements

### Requirement: Config schema validates all agent settings

The config system SHALL validate the `agent` section including the new `resilience` sub-section with `modelRetry` and `toolRetry` configurations. The `resilience` section SHALL be optional and default to disabled (maxRetries=0 for both).

#### Scenario: Config parses without resilience section
- **WHEN** config.yaml has no `agent.resilience` section
- **THEN** the config loads successfully with modelRetry.maxRetries=0 and toolRetry.maxRetries=0

#### Scenario: Config parses with resilience section
- **WHEN** config.yaml has `agent.resilience.modelRetry.maxRetries: 3` and `agent.resilience.toolRetry.maxRetries: 2` with `tools: ["web-search"]`
- **THEN** the config loads successfully with those values

#### Scenario: Config rejects invalid backoffFactor
- **WHEN** config.yaml has `agent.resilience.modelRetry.backoffFactor: 0.5`
- **THEN** config validation fails with a Zod error indicating backoffFactor must be >= 1

#### Scenario: Config rejects negative maxRetries
- **WHEN** config.yaml has `agent.resilience.modelRetry.maxRetries: -1`
- **THEN** config validation fails with a Zod error indicating maxRetries must be >= 0