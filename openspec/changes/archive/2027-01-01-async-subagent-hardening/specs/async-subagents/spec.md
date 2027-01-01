# Spec Delta

## MODIFIED Requirements

### Requirement: Async subagent configuration

The system SHALL provide an experimental, gated `subAgentsAsync` configuration section keyed by
agent name. Each entry SHALL require a `graphId` and MAY specify `url`, `headers`,
`notifyParent`, and `mode` (`isolated`|`fork`). The section SHALL default to empty so the
feature is off unless explicitly configured. At orchestrator startup, each entry SHALL undergo
semantic validation; invalid entries SHALL be logged and skipped, and async subagent definitions
SHALL be produced from validated entries only.

#### Scenario: Async subagent config is empty by default

- **WHEN** no `subAgentsAsync` section is configured
- **THEN** the resolved config SHALL contain an empty `subAgentsAsync` object
- **THEN** no async subagent definitions SHALL be produced

#### Scenario: Async subagent config is validated

- **WHEN** a `subAgentsAsync` entry is configured with a `graphId` and a `url` that passes the
  outbound allowlist
- **THEN** the config SHALL validate and expose the entry
- **THEN** an async subagent definition SHALL be produced with the configured `graphId`

#### Scenario: Invalid entries are skipped at startup

- **WHEN** a `subAgentsAsync` entry fails semantic validation (URL not on the allowlist, or
  empty `graphId`)
- **THEN** the entry SHALL be logged as a warning and skipped
- **THEN** no async subagent definition SHALL be produced for it
- **THEN** startup SHALL continue with the remaining valid entries