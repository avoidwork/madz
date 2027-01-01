# subagent-interrupt-overrides Specification

## Purpose

Per-subagent human-in-the-loop interrupt policy: definition-level `interruptOn` fields, the `subAgentsInterruptOn` config override section, resolution and inheritance semantics, tool-name validation, and namespace-agnostic interrupt surfacing.

## Requirements

### Requirement: Subagent definitions carry an optional interruptOn field

Subagent definitions SHALL support an optional `interruptOn` field mapping tool names to interrupt configurations (`boolean | InterruptOnConfig`). The field SHALL be carried through from the agent configuration entry to the built definition only when present — a definition whose configuration entry omits `interruptOn` SHALL NOT carry an `interruptOn` key.

#### Scenario: Definition with an interruptOn field

- **WHEN** an agent configuration entry declares an `interruptOn` mapping
- **THEN** the built subagent definition carries the same `interruptOn` mapping

#### Scenario: Definition without an interruptOn field

- **WHEN** an agent configuration entry omits `interruptOn`
- **THEN** the built subagent definition has no `interruptOn` key

### Requirement: Per-subagent interruptOn config override

The system SHALL accept an optional `subAgentsInterruptOn` configuration section mapping subagent names to interrupt-policy objects (tool name → `boolean | InterruptOnConfig`). The section SHALL default to an empty object so the feature is off unless explicitly configured. Malformed entries (non-string tool names, invalid config values) SHALL be rejected by config validation.

#### Scenario: Valid override is accepted

- **WHEN** `subAgentsInterruptOn` maps a subagent name to a tool-name-to-policy object
- **THEN** config validation succeeds and the override is available at definition-build time

#### Scenario: Default is empty

- **WHEN** config is parsed without a `subAgentsInterruptOn` section
- **THEN** the resolved section is an empty object

#### Scenario: Malformed override is rejected

- **WHEN** `subAgentsInterruptOn` contains an entry that is not a tool-name-to-policy object
- **THEN** config validation fails with a descriptive error

### Requirement: Interrupt policy resolution and inheritance

When subagent definitions are built, the effective interrupt policy for each subagent SHALL be resolved in this order: (1) the `subAgentsInterruptOn` config override for that subagent name, (2) the definition's own `interruptOn` field, (3) inheritance of the orchestrator's interrupt configuration. A subagent with neither an override nor a definition field SHALL omit the key so the orchestrator-level configuration is inherited.

#### Scenario: Config override wins over definition field

- **WHEN** both a `subAgentsInterruptOn` override and a definition `interruptOn` field exist for the same subagent
- **THEN** the compiled subagent uses the config override

#### Scenario: Definition field applies when no override exists

- **WHEN** a definition declares `interruptOn` and no config override exists for that subagent
- **THEN** the compiled subagent uses the definition's `interruptOn`

#### Scenario: Absent policy inherits the orchestrator configuration

- **WHEN** neither an override nor a definition field exists for a subagent
- **THEN** the subagent's interrupt policy is governed by the orchestrator's configuration

#### Scenario: Empty policy disables interrupts

- **WHEN** a subagent's resolved interrupt policy is an empty object
- **THEN** the subagent performs no human-in-the-loop interrupts

### Requirement: Interrupt tool names are validated against the subagent's tools

At definition-build time, the system SHALL validate that every tool name in a subagent's resolved interrupt policy is among that subagent's available tools. An unknown tool name SHALL fail definition generation with a descriptive error identifying the subagent and the offending tool name, rather than silently never interrupting.

#### Scenario: Unknown tool name is rejected

- **WHEN** a subagent's interrupt policy names a tool the subagent does not carry
- **THEN** definition generation fails with an error identifying the subagent and the tool name

#### Scenario: Valid tool names are accepted

- **WHEN** a subagent's interrupt policy names only tools the subagent carries
- **THEN** definition generation succeeds

### Requirement: Subagent interrupts surface in the parent stream

Human-in-the-loop interrupts originating from a subagent SHALL surface in the parent stream through the existing interrupt-detection path, regardless of the subagent namespace that produced them. Interrupt payloads that do not carry a clarify question (e.g. tool-approval action requests) SHALL NOT crash the stream consumer.

#### Scenario: Subagent interrupt is detected

- **WHEN** a stream chunk carries an interrupt payload originating from a subagent namespace
- **THEN** the interrupt is detected and surfaced to the caller

#### Scenario: Non-clarify interrupt payload does not crash

- **WHEN** an interrupt payload carries a tool-approval action request without a `question` field
- **THEN** the stream consumer handles it without throwing
