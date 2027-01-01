# Spec: subagent-interrupt-overrides

## Purpose

Allows per-subagent `interruptOn` overrides so each subagent can require human approval for a different set of tools than the orchestrator does.

## Requirements

### REQ-1: Config Schema

The system SHALL provide a `subAgentsInterruptOn` config section modeled as `Record<string, string[]>` (agent name → array of tool names). The schema SHALL default to an empty object `{}`. The section SHALL be validated by a Zod schema in `src/config/schemas/subAgentsInterruptOn.js`.

### REQ-2: Override Application

When `subAgentsInterruptOn[agentName]` is defined (an array, possibly empty), the subagent definition SHALL carry `interruptOn` set to that array. When the field is absent (undefined), the subagent definition SHALL NOT carry `interruptOn`, preserving inheritance of the orchestrator's list.

### REQ-3: Empty List Semantics

An empty array `[]` on a subagent SHALL mean the subagent never interrupts. This is distinct from the field being absent (which means inherit).

### REQ-4: Security Floor

The orchestrator's interrupt list is a floor, not a ceiling. A subagent's `interruptOn` may add tools to the interrupt list but the system SHALL refuse at startup when a subagent has `interruptOn: []` (empty) AND has any write-capable tool (tools requiring `filesystem:write` or `process:spawn` permissions).

### REQ-5: Read-Only Subagents

A subagent with `interruptOn: []` that has NO write-capable tools SHALL pass validation. This allows read-only subagents (e.g., `research`) to never interrupt.

### REQ-6: Env Var Support

The config section SHALL be resolvable from environment variables following the existing loader pattern (e.g., `SUB_AGENTS_INTERRUPT_ON_CODING`). Env var names SHALL NOT carry the MADZ_ prefix.

### REQ-7: Non-existent Agent

An override naming a subagent that does not exist in the agent definitions SHALL be ignored (no error, no effect).

## Scenarios

### Scenario: Override replaces orchestrator list

Given a subagent "security-audit" with `subAgentsInterruptOn: { "security-audit": ["process", "restrictedProcess"] }`
When the subagent definition is constructed
Then the definition carries `interruptOn: ["process", "restrictedProcess"]`

### Scenario: Empty list on read-only subagent

Given a subagent "research" with `subAgentsInterruptOn: { "research": [] }`
When the subagent definition is constructed
Then the definition carries `interruptOn: []`
And startup validation passes (research has no write-capable tools)

### Scenario: Empty list on write-capable subagent

Given a subagent "coding" with `subAgentsInterruptOn: { "coding": [] }`
When startup validation runs
Then the system throws an error identifying "coding" and its write-capable tools

### Scenario: Absent field inherits

Given no entry for "research" in `subAgentsInterruptOn`
When the subagent definition is constructed
Then the definition does NOT carry `interruptOn`
And the subagent inherits the orchestrator's interrupt list