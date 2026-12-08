# Spec Delta

## ADDED Requirements

### Requirement: Alias map overrides destination
The system SHALL apply an explicit environment-only alias map that overrides the destination config path, writing the source variable's value to the destination even when the destination already holds a value, and applying it after all other config-structure work so no later pass overwrites it.

#### Scenario: Alias map bypasses the prefix allowlist
- **WHEN** a source variable whose name does not match any known config section prefix is mapped onto a destination env var
- **THEN** the source variable's value is placed at the destination config path regardless of the prefix allowlist

#### Scenario: Alias map overrides an existing destination value
- **WHEN** the destination config path already holds a value and the alias map maps a source variable onto it
- **THEN** the destination is overwritten with the source variable's value

#### Scenario: Alias map is applied last
- **WHEN** the alias map is applied after `syncEnv` and `_resolveEnvRecursively`
- **THEN** the mapped value is not overwritten by a later resolution pass
