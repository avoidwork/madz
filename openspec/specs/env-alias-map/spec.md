# env-alias-map Specification

## Purpose

Defines how an explicitly-stated mapping of arbitrarily-named environment variables onto
madz config dot-paths is transported, validated, and applied at config load, so that a
deployment whose secrets are injected under a foreign naming convention can place them
without editing source or relying on name derivation.

## Requirements

### Requirement: Explicit env-var alias map

The system SHALL support an explicit mapping from environment variable names to madz config
dot-paths, supplied as a single base64-encoded JSON object in an environment variable. The
mapping SHALL be stated, never derived heuristically from the variable name.

#### Scenario: An aliased variable is placed at its mapped dot-path

- **GIVEN** an alias map naming `GH_TOKEN` as `providers.openai.credentials.apiKey`
- **WHEN** `GH_TOKEN` is set in the environment and config is loaded
- **THEN** the resolved config carries the value at `providers.openai.credentials.apiKey`

#### Scenario: An aliased variable bypasses the prefix allowlist

- **GIVEN** an alias map naming `GH_TOKEN` as `providers.openai.credentials.apiKey`
- **WHEN** `GH_TOKEN` is set and its first segment would not pass the prefix allowlist
- **THEN** the variable is still placed at its mapped dot-path

#### Scenario: A variable absent from the map is unaffected

- **GIVEN** an alias map that does not name `SOME_OTHER_TOKEN`
- **WHEN** `SOME_OTHER_TOKEN` is set in the environment
- **THEN** it is handled by the existing allowlist and reverse-map logic, unchanged

#### Scenario: An empty alias map changes nothing

- **GIVEN** no alias map variable is set in the environment
- **WHEN** config is loaded
- **THEN** resolution proceeds exactly as it did before the map existed

### Requirement: Alias map validation is strict and never silent

The system SHALL reject a malformed alias map with an error identifying the specific defect.
A malformed map SHALL NOT be ignored, skipped, or partially applied.

#### Scenario: Invalid base64 is rejected

- **GIVEN** an alias map variable whose value is not valid base64
- **WHEN** config is loaded
- **THEN** loading fails with an error naming the variable and the invalid-encoding defect

#### Scenario: Non-object JSON is rejected

- **GIVEN** an alias map variable whose decoded value is a JSON array, string, or number
- **WHEN** config is loaded
- **THEN** loading fails with an error naming the variable and the expected-object defect

#### Scenario: Nested objects are rejected

- **GIVEN** an alias map whose decoded value nests an object as a map value
- **WHEN** config is loaded
- **THEN** loading fails with an error naming the offending key

#### Scenario: An empty key or value is rejected

- **GIVEN** an alias map containing an empty key or an empty value
- **WHEN** config is loaded
- **THEN** loading fails with an error naming the offending entry

### Requirement: Alias-resolved values are not type-coerced

The system SHALL assign an alias-resolved value as a string. It SHALL NOT pass the value
through the general config value parser, so a secret that looks numeric or boolean remains a
string.

#### Scenario: A numeric-looking secret stays a string

- **GIVEN** an alias map naming `GH_TOKEN` as `providers.openai.credentials.apiKey`
- **WHEN** `GH_TOKEN` is set to a purely numeric value
- **THEN** the resolved config holds that value as a string, not a number

#### Scenario: A boolean-looking secret stays a string

- **GIVEN** an alias map naming `GH_TOKEN` as `providers.openai.credentials.apiKey`
- **WHEN** `GH_TOKEN` is set to `true`
- **THEN** the resolved config holds the string `true`, not the boolean `true`

### Requirement: The alias wins over derived env vars and explicit config

The alias map SHALL be applied last, after the general env-var resolution pass, so an
alias-resolved value supersedes both a derived environment variable and an explicit
`config.yaml` value at the same path. The map is explicit and stated, so it is authoritative.

#### Scenario: An alias supersedes a derived env var

- **GIVEN** an alias map naming `GH_TOKEN` as `providers.openai.credentials.apiKey`
- **WHEN** both `GH_TOKEN` and the derived `OPENAI_API_KEY` are set
- **THEN** the resolved config holds the `GH_TOKEN` value

#### Scenario: An alias supersedes an explicit YAML value

- **GIVEN** an alias map naming `GH_TOKEN` as `providers.openai.credentials.apiKey`
- **WHEN** `config.yaml` sets that path and `GH_TOKEN` is also set
- **THEN** the resolved config holds the `GH_TOKEN` value

### Requirement: The alias map carries names only

The alias map SHALL contain environment variable names and config dot-paths. It SHALL NOT
contain secret values, and no resolved value SHALL be written to any log at any level.

#### Scenario: No resolved value is logged

- **GIVEN** an alias map successfully resolving a secret to a config path
- **WHEN** config loading completes
- **THEN** no log record at any level contains the resolved value

#### Scenario: A value in the map is rejected

- **GIVEN** an alias map whose value is a secret rather than a config dot-path
- **WHEN** config is loaded
- **THEN** loading fails rather than treating the secret as a config path
