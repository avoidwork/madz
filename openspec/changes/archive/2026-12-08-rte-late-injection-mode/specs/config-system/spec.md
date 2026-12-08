# Spec Delta

## ADDED Requirements

### Requirement: Config schema declares the rteLateInjection flag
The system SHALL declare a top-level `rteLateInjection` boolean in `ConfigSchema` defaulting to `false`, and SHALL make it resolvable from the `RTE_LATE_INJECTION` environment variable via the existing env-var resolver, so the key is recognized by `KNOWN_SECTIONS` for `syncEnv`.

#### Scenario: rteLateInjection resolves from environment variable
- **WHEN** the `RTE_LATE_INJECTION` environment variable is set to `true`
- **THEN** the resolved config's `rteLateInjection` is `true`

#### Scenario: rteLateInjection defaults to false
- **WHEN** neither the environment variable nor the config key is set
- **THEN** the resolved config's `rteLateInjection` is `false`
