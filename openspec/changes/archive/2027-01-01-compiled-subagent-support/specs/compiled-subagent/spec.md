# Spec: compiled-subagent

## Purpose

Defines the contract for subagent definitions backed by compiled LangGraph graphs, including validation rules, construction semantics, and integration with the orchestrator.

## ADDED Requirements

### Requirement: Compiled SubAgent Definition Shape
The system SHALL accept a subagent definition carrying `name` (non-empty string), `description` (non-empty string), and `runnable` (a compiled LangGraph graph). An optional `mode` field (`"isolated"` or `"fork"`) SHALL be accepted. The definition SHALL NOT carry `prompt`, `systemPrompt`, `model`, or `tools` fields.

#### Scenario: Valid compiled definition
- **WHEN** a definition is constructed with `{ name: "workflow", description: "...", graph: compiledGraph }`
- **THEN** the factory returns a `CompiledSubAgent`-shaped object with `runnable` set to the graph

#### Scenario: Missing name rejected
- **WHEN** a definition is constructed without a `name`
- **THEN** the factory throws a `TypeError`

#### Scenario: Missing description rejected
- **WHEN** a definition is constructed without a `description`
- **THEN** the factory throws a `TypeError`

#### Scenario: Missing graph rejected
- **WHEN** a definition is constructed without a `graph`/`runnable`
- **THEN** the factory throws a `TypeError`

### Requirement: Mutually Exclusive Prompt and Graph
A definition SHALL carry exactly one of prompt-based fields (`prompt`/`systemPrompt`) or graph-based fields (`graph`/`runnable`). Carrying both SHALL be rejected at construction time.

#### Scenario: Both prompt and graph rejected
- **WHEN** a definition is constructed with both `prompt` and `graph`
- **THEN** the factory throws a `TypeError` naming the conflict

### Requirement: Fork Mode Stripping
Compiled subagent definitions SHALL respect the `agent.subagentForkMode` config toggle. When the toggle is false (default), `mode: "fork"` SHALL be stripped from the definition before it reaches the SDK.

#### Scenario: Fork mode stripped when toggle is off
- **WHEN** `agent.subagentForkMode` is false and a compiled definition has `mode: "fork"`
- **THEN** the `mode` field is removed from the returned definition

#### Scenario: Fork mode preserved when toggle is on
- **WHEN** `agent.subagentForkMode` is true and a compiled definition has `mode: "fork"`
- **THEN** the `mode` field is preserved

### Requirement: Orchestrator Integration
Compiled subagent definitions SHALL be combined with prompt-based and async subagent definitions and passed to `createDeepAgent()` as part of the `subagents` array.

#### Scenario: Compiled subagent reaches the SDK
- **WHEN** a compiled subagent definition is registered
- **THEN** it appears in the `subagents` array passed to `createDeepAgent()`

### Requirement: Empty interruptOn Validation Skipped
The existing empty-`interruptOn` security validation SHALL NOT apply to compiled subagent definitions, since the `CompiledSubAgent` interface does not carry an `interruptOn` field.

#### Scenario: No interruptOn check on compiled definitions
- **WHEN** a compiled subagent definition is processed by the orchestrator
- **THEN** the empty-interruptOn validation is skipped for it