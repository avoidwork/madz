# Spec: subagent-fork-mode

## Purpose

Global toggle controlling whether subagents declaring `mode: "fork"` inherit the parent's conversation history or run isolated.

## Requirements

### REQ-1: Config Field

The system SHALL provide an `agent.subagentForkMode` boolean configuration field in `config.yaml`, validated by a Zod schema in `src/config/schemas/agent.js`. The field SHALL default to `false`.

### REQ-2: Strip When False

When `agent.subagentForkMode` is `false` (or absent), the system SHALL remove the `mode` property from any subagent definition where `mode === "fork"` before the definition is returned from `createSubagentDefinitions`. This ensures the deepagents SDK never receives fork mode and all subagents run isolated.

### REQ-3: Preserve When True

When `agent.subagentForkMode` is `true`, the system SHALL preserve the `mode` property on subagent definitions that declare `mode: "fork"`, allowing the deepagents SDK to wire fork behavior (parent history inheritance).

### REQ-4: No-Mode Unaffected

Subagent definitions that do not declare a `mode` property SHALL be unaffected by the toggle — no property is added or removed.

### REQ-5: Non-Disturbance

Stripping `mode` SHALL NOT disturb any other field on the definition object (tools, middleware, skills, description, model, systemPrompt, name).

### REQ-6: Async Subagents Unaffected

The toggle SHALL NOT affect async subagent definitions built by `createAsyncSubagentDefinitions`. Async subagents carry `mode` from their explicit config entry and are remote — their mode is the operator's per-entry choice.

## Scenarios

### Scenario: Toggle false, definition has fork mode

```gherkin
Given agent.subagentForkMode is false
And a subagent definition declares mode: "fork"
When createSubagentDefinitions builds the definition
Then the returned definition SHALL NOT have a mode property
```

### Scenario: Toggle true, definition has fork mode

```gherkin
Given agent.subagentForkMode is true
And a subagent definition declares mode: "fork"
When createSubagentDefinitions builds the definition
Then the returned definition SHALL have mode: "fork"
```

### Scenario: Toggle false, definition has no mode

```gherkin
Given agent.subagentForkMode is false
And a subagent definition has no mode property
When createSubagentDefinitions builds the definition
Then the returned definition SHALL NOT have a mode property
And all other fields SHALL be intact
```

### Scenario: Toggle absent (defaults to false)

```gherkin
Given agent.subagentForkMode is not set in config
When the config is loaded
Then agent.subagentForkMode SHALL resolve to false
```