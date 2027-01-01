# Proposal

## Why

Human-in-the-loop interrupts are configured globally — a single list of tool names that pause the run for approval. This works for the orchestrator but not for subagents. A `security-audit` subagent that can execute shell commands should require approval even when the orchestrator's list doesn't include that tool. Conversely, a `research` subagent that only reads should never interrupt. Today neither is expressible.

## What Changes

- Add a `subAgentsInterruptOn` config section (Zod schema + config.yaml entry) mapping agent names to arrays of tool names
- Apply the override at the definition-construction site in `src/agent/deepAgents.js`, alongside existing per-subagent temperature/reasoning overrides
- Add startup validation: refuse an empty `interruptOn` on a subagent that has write-capable tools
- Add unit tests for schema validation, override application, and security validation

## Capabilities

### New Capabilities
- `subagent-interrupt-overrides`: Per-subagent interruptOn configuration allowing each subagent to replace the orchestrator's HITL interrupt list, with security floor enforcement

### Modified Capabilities

(none)

## Impact

- `src/config/schemas/subAgentsInterruptOn.js` (new file)
- `src/config/schemas/index.js` (add export)
- `src/config/config.js` (import + wire into ConfigSchema)
- `config.yaml` (add `subAgentsInterruptOn: {}`)
- `src/agent/deepAgents.js` (apply override + startup validation)
- `tests/unit/config-subAgentsInterruptOn.test.js` (new test file)
- No new packages required

## Non-goals

- Transitive interruptOn propagation to nested subagents
- Additive merge of orchestrator + subagent interrupt lists (the override is a replacement)
- Runtime dynamic changes to interruptOn (config is read at startup)
- Changes to the orchestrator's own interrupt behavior