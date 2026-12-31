# Spec Delta: subagent-fork-mode

## Purpose

Context-aware subagent delegation: defines which subagents are fork-capable, the global `agent.subagentForkMode` enable flag, the gating semantics applied when subagent definitions are built, and the passthrough of fork mode to the deepagents SDK.

## ADDED Requirements

### Requirement: Fork-capable subagent set

The system SHALL designate exactly three subagents — `code-review`, `debug`, and `research` — as fork-capable. Their definitions SHALL declare fork intent (`mode: "fork"`) in the static agent configuration table. All other subagents SHALL NOT declare fork intent and SHALL run in the SDK's default isolated mode.

#### Scenario: Fork-capable agents declare fork intent
- **WHEN** all agent definitions are built from the static configuration table
- **THEN** the `code-review`, `debug`, and `research` definitions carry `mode: "fork"`
- **AND** the remaining nine definitions carry no `mode` key at all (not `undefined`)

#### Scenario: Non-fork agents are unaffected
- **WHEN** all agent definitions are built with fork mode enabled in config
- **THEN** agents other than `code-review`, `debug`, and `research` still run isolated

### Requirement: Global fork-mode enable flag

The system SHALL provide a boolean configuration flag `agent.subagentForkMode` that defaults to `false` when absent from the configuration. The flag SHALL be validated by the config schema like all other agent configuration keys, and its default SHALL be documented in `config.yaml`.

#### Scenario: Default configuration keeps fork mode off
- **WHEN** the configuration is loaded without an `agent.subagentForkMode` key
- **THEN** the resolved config reports `agent.subagentForkMode === false`

#### Scenario: Flag enabled in configuration
- **WHEN** `config.yaml` sets `agent.subagentForkMode: true`
- **THEN** the resolved config reports `agent.subagentForkMode === true`

#### Scenario: Invalid flag type rejected
- **WHEN** `agent.subagentForkMode` is set to a non-boolean value
- **THEN** config validation rejects it with a schema error

### Requirement: Gated fork-mode passthrough to the SDK

When subagent definitions are built for the orchestrator, the system SHALL gate fork mode on `agent.subagentForkMode`. When the flag is `false`, every definition SHALL have any `mode` key stripped before being passed to the deepagents SDK, so all subagents run isolated. When the flag is `true`, fork-capable definitions SHALL carry `mode: "fork"` through to the SDK subagent spec. Gating SHALL occur at definition-build time, keeping the static configuration table declarative.

#### Scenario: Flag off strips fork mode
- **WHEN** subagent definitions are built with `agent.subagentForkMode` false
- **THEN** no definition passed to the SDK carries `mode: "fork"`
- **AND** all subagents run in isolated mode

#### Scenario: Flag on forwards fork mode
- **WHEN** subagent definitions are built with `agent.subagentForkMode` true
- **THEN** the `code-review`, `debug`, and `research` definitions passed to the SDK carry `mode: "fork"`

### Requirement: Fork mode grants no additional permissions

Fork-mode subagents SHALL NOT receive broader permissions than the parent orchestrator. Permission deny rules SHALL be inherited as the SDK provides them by default; the system SHALL NOT relax, filter, or override permission rules when fork mode is enabled.

#### Scenario: Permissions unchanged by fork mode
- **WHEN** a fork-capable subagent runs with fork mode enabled
- **THEN** its permission rules match the rules the SDK applies to inherited context, with no madz-side relaxation