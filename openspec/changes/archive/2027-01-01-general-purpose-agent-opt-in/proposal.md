# Proposal

## Why

The `general-purpose` catch-all subagent is controlled by a hardcoded `generalPurposeAgent: false` in `src/agent/deepAgents.js`. Operators who want an open-ended fallback subagent cannot enable it without modifying source code. Making it configurable allows deliberate opt-in through `config.yaml`.

## What Changes

- Add `agent.generalPurposeAgent` boolean field to `AgentSchema` (default `false`)
- Wire the config value to the `createDeepAgent` call, replacing the hardcoded `false`
- Add unit tests for the schema field and config propagation

## Capabilities

### New Capabilities

- `general-purpose-agent-toggle`: Config-driven opt-in toggle for the deepagents auto-injected `general-purpose` catch-all subagent.

### Modified Capabilities

(none)

## Impact

- `src/config/schemas/agent.js` — new field in `AgentSchema`
- `src/agent/deepAgents.js` — single-line change at the `createDeepAgent` call
- `tests/unit/config/` — new test file
- No new dependencies
- No breaking changes — default preserves current behavior (`false`)

## Non-goals

- Changing the tools or permissions the catch-all subagent receives
- Adding per-subagent general-purpose configuration
- Removing the capability entirely