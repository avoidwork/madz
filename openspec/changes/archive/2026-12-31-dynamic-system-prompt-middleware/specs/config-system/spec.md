# Spec Delta: config-system

## ADDED Requirements

### Requirement: Dynamic prompt config section

The system SHALL support a `dynamicPrompt` configuration section validated by a zod schema in `src/config/schemas/` and registered in the root `ConfigSchema`, so it is loaded, validated, and exposed by the config loader like every other section.

#### Scenario: Section present with defaults

- **WHEN** `config.yaml` omits the `dynamicPrompt` section
- **THEN** the resolved config exposes `dynamicPrompt` with `enabled: false`, an empty `fragments` array, and a positive default `maxSectionChars`

### Requirement: Dynamic prompt fragment shape

Each `dynamicPrompt` fragment SHALL have a `when` object with a required `featureFlag` string (the runtime context feature flag name that gates it) and a required non-empty `text` string (the prompt section to append).

#### Scenario: Valid fragments accepted

- **WHEN** `config.yaml` defines fragments with `when.featureFlag` and `text`
- **THEN** the resolved config exposes the fragments unchanged

#### Scenario: Invalid fragment rejected

- **WHEN** a fragment omits `text` or provides a non-string `featureFlag`
- **THEN** config validation fails with a clear error

### Requirement: Dynamic prompt defaults are production-safe

With no configuration, the `dynamicPrompt` section SHALL produce no dynamic fragments: `enabled` defaults to `false` and `fragments` defaults to empty.

#### Scenario: Unconfigured section appends nothing

- **WHEN** no `dynamicPrompt` configuration exists
- **THEN** no dynamic prompt sections are appended to any system prompt