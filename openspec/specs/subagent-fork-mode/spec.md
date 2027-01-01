# subagent-fork-mode Specification

## Purpose

Global toggle controlling whether subagents declaring `mode: "fork"` inherit the parent's conversation history or run isolated.

## Requirements

### Requirement: Config Field

The system SHALL provide an `agent.subagentForkMode` boolean configuration field in `config.yaml`, validated by a Zod schema in `src/config/schemas/agent.js`. The field SHALL default to `false`.

#### Scenario: Toggle absent defaults to false

- **GIVEN** agent.subagentForkMode is not set in config
- **WHEN** the config is loaded
- **THEN** agent.subagentForkMode SHALL resolve to false

### Requirement: Strip When False

When `agent.subagentForkMode` is `false` (or absent), the system SHALL remove the `mode` property from any subagent definition where `mode === "fork"` before the definition is returned from `createSubagentDefinitions`. This ensures the deepagents SDK never receives fork mode and all subagents run isolated.

#### Scenario: Toggle false strips fork mode

- **GIVEN** agent.subagentForkMode is false
- **AND** a subagent definition declares mode: "fork"
- **WHEN** createSubagentDefinitions builds the definition
- **THEN** the returned definition SHALL NOT have a mode property

### Requirement: Preserve When True

When `agent.subagentForkMode` is `true`, the system SHALL preserve the `mode` property on subagent definitions that declare `mode: "fork"`, allowing the deepagents SDK to wire fork behavior (parent history inheritance).

#### Scenario: Toggle true preserves fork mode

- **GIVEN** agent.subagentForkMode is true
- **AND** a subagent definition declares mode: "fork"
- **WHEN** createSubagentDefinitions builds the definition
- **THEN** the returned definition SHALL have mode: "fork"

### Requirement: No-Mode Unaffected

Subagent definitions that do not declare a `mode` property SHALL be unaffected by the toggle — no property is added or removed.

#### Scenario: Definition without mode is unaffected

- **GIVEN** agent.subagentForkMode is false
- **AND** a subagent definition has no mode property
- **WHEN** createSubagentDefinitions builds the definition
- **THEN** the returned definition SHALL NOT have a mode property
- **AND** all other fields SHALL be intact

### Requirement: Non-Disturbance

Stripping `mode` SHALL NOT disturb any other field on the definition object (tools, middleware, skills, description, model, systemPrompt, name).

#### Scenario: Stripping preserves other fields

- **GIVEN** agent.subagentForkMode is false
- **AND** a subagent definition declares mode: "fork" with tools and middleware
- **WHEN** the mode is stripped
- **THEN** tools, middleware, description, model, and name SHALL remain intact

### Requirement: Async Subagents Unaffected

The toggle SHALL NOT affect async subagent definitions built by `createAsyncSubagentDefinitions`. Async subagents carry `mode` from their explicit config entry and are remote — their mode is the operator's per-entry choice.

#### Scenario: Async subagent mode is never stripped

- **GIVEN** agent.subagentForkMode is false
- **AND** an async subagent config entry declares mode: "fork"
- **WHEN** createAsyncSubagentDefinitions builds the definition
- **THEN** the returned definition SHALL have mode: "fork"
