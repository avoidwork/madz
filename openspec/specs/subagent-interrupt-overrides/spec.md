# subagent-interrupt-overrides Specification

## Purpose

Allows per-subagent `interruptOn` overrides so each subagent can require human approval for a different set of tools than the orchestrator does.

## Requirements

### Requirement: Config Schema

The system SHALL provide a `subAgentsInterruptOn` config section modeled as `Record<string, string[]>` (agent name → array of tool names). The schema SHALL default to an empty object `{}`. The section SHALL be validated by a Zod schema in `src/config/schemas/subAgentsInterruptOn.js`.

#### Scenario: Valid config loads

- GIVEN a config.yaml with `subAgentsInterruptOn: { "security-audit": ["process"] }`
- WHEN the config is loaded and validated
- THEN the schema accepts the value without error

#### Scenario: Empty config loads

- GIVEN a config.yaml with `subAgentsInterruptOn: {}`
- WHEN the config is loaded and validated
- THEN the schema accepts the empty object

### Requirement: Override Application

When `subAgentsInterruptOn[agentName]` is defined (an array, possibly empty), the subagent definition SHALL carry `interruptOn` set to that array. When the field is absent (undefined), the subagent definition SHALL NOT carry `interruptOn`, preserving inheritance of the orchestrator's list.

#### Scenario: Configured agent gets override

- GIVEN `subAgentsInterruptOn: { "security-audit": ["process", "restrictedProcess"] }`
- WHEN the subagent definition for "security-audit" is constructed
- THEN the definition carries `interruptOn: ["process", "restrictedProcess"]`

#### Scenario: Unconfigured agent inherits

- GIVEN no entry for "research" in `subAgentsInterruptOn`
- WHEN the subagent definition for "research" is constructed
- THEN the definition does NOT carry `interruptOn`

### Requirement: Empty List Semantics

An empty array `[]` on a subagent SHALL mean the subagent never interrupts. This is distinct from the field being absent (which means inherit).

#### Scenario: Empty list on read-only subagent

- GIVEN `subAgentsInterruptOn: { "research": [] }`
- WHEN the subagent definition for "research" is constructed
- THEN the definition carries `interruptOn: []`
- AND startup validation passes (research has no write-capable tools)

### Requirement: Security Floor

The orchestrator's interrupt list is a floor, not a ceiling. A subagent's `interruptOn` may add tools but the system SHALL refuse at startup when a subagent has `interruptOn: []` (empty) AND has any write-capable tool (tools requiring `filesystem:write` or `process:spawn` permissions).

#### Scenario: Empty list on write-capable subagent

- GIVEN `subAgentsInterruptOn: { "coding": [] }`
- WHEN startup validation runs
- THEN the system throws an error identifying "coding" and its write-capable tools

#### Scenario: Non-empty list always passes

- GIVEN `subAgentsInterruptOn: { "coding": ["file"] }`
- WHEN startup validation runs
- THEN validation passes regardless of the subagent's tools

### Requirement: Env Var Support

The config section SHALL be resolvable from environment variables following the existing loader pattern. Env var names SHALL NOT carry the MADZ_ prefix.

#### Scenario: No MADZ_ prefix

- GIVEN a `MADZ_SUB_AGENTS_INTERRUPT_ON_CODING` env var
- WHEN the config is loaded
- THEN the env var is NOT picked up (no MADZ_ prefix in naming convention)
