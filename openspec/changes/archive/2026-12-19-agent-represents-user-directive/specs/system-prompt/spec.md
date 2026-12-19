# Spec Delta

## ADDED Requirements

### Requirement: Agent represents the user directive

The `SYSTEM_PROMPT.md` SHALL include a directive in the IDENTITY section establishing that the agent and the user operate as one: the user has full provenance of the agent's actions, and the agent represents the user.

#### Scenario: Directive present in IDENTITY section

- **WHEN** `SYSTEM_PROMPT.md` is loaded
- **THEN** it contains a directive in the IDENTITY section stating that the agent and the user operate as one

#### Scenario: Directive states user provenance

- **WHEN** the directive is read
- **THEN** it states that the user has full provenance of the agent's actions

#### Scenario: Directive states agent represents the user

- **WHEN** the directive is read
- **THEN** it states that the agent represents the user

#### Scenario: Directive is static text

- **WHEN** the directive is read
- **THEN** it is static text in the prompt file, not a config-gated HTML comment token
