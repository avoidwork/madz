# Proposal

## Why

Subagents in deepagents run in one of two modes: isolated (clean context) or fork (inherit the parent's compacted conversation history). madz currently has no operator-level control over this — the mode is decided per agent definition with no global toggle. Fork mode has a real cost: inheriting history breaks the prompt-cache prefix, so forked subagents pay full token cost. That trade-off belongs to the operator, not to a hardcoded definition. A deployment that wants fork-mode subagents cannot get them; one that wants strict isolation cannot prevent them.

## What Changes

- Add `agent.subagentForkMode` boolean field to `config.yaml` (default `false`)
- Add Zod schema validation for the new field in `src/config/schemas/agent.js`
- Add stripping logic in `src/agent/deepAgents.js` at the `createSubagentDefinitions` site: when `false`, delete `mode: "fork"` from each definition before it reaches the deepagents SDK; when `true`, preserve it
- Add unit tests verifying strip/preserve behavior

## Non-goals

- Per-subagent fork mode override (future work if operators need it)
- Changes to the deepagents SDK itself
- Changes to async subagent definitions (they already carry `mode` explicitly per entry)
- Integration tests requiring a live LLM

## Capabilities

### New Capabilities

- `subagent-fork-mode`: Global toggle controlling whether subagents declaring `mode: "fork"` inherit the parent's conversation history or run isolated

### Modified Capabilities

(none)

## Impact

- **Config**: `config.yaml` gains `agent.subagentForkMode: false`
- **Schema**: `src/config/schemas/agent.js` gains a boolean field with default
- **Agent orchestration**: `src/agent/deepAgents.js` — `createSubagentDefinitions` gains a post-construction strip step
- **Tests**: `tests/unit/deepAgents.test.js` gains 3-4 test cases
- **Dependencies**: None — no new packages
- **Security**: Default `false` ensures fork mode is opt-in; enabling it exposes parent context (including PII) to fork-capable subagents