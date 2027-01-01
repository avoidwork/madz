# Spec Delta: general-purpose-subagent

## Purpose

Defines the opt-in `agent.generalPurposeAgent` configuration flag that
re-enables deepagents' auto-injected `general-purpose` catch-all subagent as a
delegation target for open-ended tasks, with default-off semantics that
preserve current behavior.

## ADDED Requirements

### Requirement: General-purpose subagent enable flag

The system SHALL provide a boolean configuration flag `agent.generalPurposeAgent`
that defaults to `false` when absent from the configuration. The flag SHALL be
validated by the config schema like all other agent configuration keys, and its
default SHALL be documented in `config.yaml`.

#### Scenario: Flag absent from configuration
- **WHEN** the configuration contains no `agent.generalPurposeAgent` key
- **THEN** the parsed configuration SHALL report the flag as `false`

#### Scenario: Flag explicitly set
- **WHEN** the configuration sets `agent.generalPurposeAgent: true`
- **THEN** the parsed configuration SHALL report the flag as `true`

### Requirement: Gated general-purpose subagent injection

When the orchestrator agent is built, the system SHALL pass
`agent.generalPurposeAgent` through to the deepagents SDK as the
`generalPurposeAgent` option. When the flag is `false`, no `general-purpose`
subagent SHALL exist and agent construction SHALL behave exactly as it does
without the flag. When the flag is `true`, the deepagents library SHALL inject
the `general-purpose` subagent with the orchestrator's model, tools, backend,
and permissions.

#### Scenario: Flag off (default)
- **WHEN** the agent is built with `agent.generalPurposeAgent: false`
- **THEN** the SDK SHALL receive `generalPurposeAgent: false`
- **AND** no `general-purpose` subagent SHALL be available for delegation

#### Scenario: Flag on
- **WHEN** the agent is built with `agent.generalPurposeAgent: true`
- **THEN** the SDK SHALL receive `generalPurposeAgent: true`
- **AND** the `general-purpose` subagent SHALL be available for delegation
- **AND** it SHALL inherit the orchestrator's model, tools, and permissions

### Requirement: Interpreter allowlist recognizes general-purpose when enabled

When `agent.generalPurposeAgent` is `true`, the subagent names list used to
validate the `agent.interpreterSubagents` allowlist SHALL include
`general-purpose`. When the flag is `false`, the names list SHALL NOT include
it, and listing `general-purpose` in the allowlist SHALL be rejected as an
unknown subagent.

#### Scenario: Allowlist entry valid when flag on
- **WHEN** the flag is `true` and `agent.interpreterSubagents` contains
  `general-purpose`
- **THEN** allowlist validation SHALL succeed

#### Scenario: Allowlist entry invalid when flag off
- **WHEN** the flag is `false` and `agent.interpreterSubagents` contains
  `general-purpose`
- **THEN** allowlist validation SHALL fail with an unknown-subagent error