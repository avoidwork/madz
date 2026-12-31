# Proposal

## Why

All 12 madz subagents start with a blank context — only their `systemPrompt` and the delegated task. Three of them (`code-review`, `debug`, `research`) need the parent's conversation history to do their job well: code-review needs the full diff discussion, debug needs the error trace and reproduction context, research needs to know what the user is trying to accomplish. The deepagents SDK (pinned `^1.18.0`) supports `mode: "fork"` on subagent specs, which hands the subagent the parent's compacted history plus inherited skills, with its `systemPrompt` appended to the inherited context.

## What Changes

- Add `agent.subagentForkMode` boolean config flag (default `false`) to the agent config schema and `config.yaml`, so operators can enable fork mode globally — a kill switch for the prompt-caching cost fork mode incurs.
- Mark `code-review`, `debug`, and `research` as fork-capable in `AGENT_CONFIGS` (`src/agent/agentDefinitions.js`) via `mode: "fork"`, carried through `createAgentDefinition` onto built definitions (key omitted when absent, mirroring the `responseFormat` pattern).
- Gate and forward `mode` in `createSubagentDefinitions()` (`src/agent/deepAgents.js`): when the flag is `false`, `mode` is stripped from every definition (SDK default `isolated` applies); when `true`, fork-capable definitions pass `mode: "fork"` to the SDK.
- Add unit tests covering mode passthrough and config gating.

## Capabilities

### New Capabilities

- `subagent-fork-mode`: Context-aware subagent delegation — which subagents are fork-capable, the global enable flag, gating semantics, and passthrough to the deepagents SDK.

### Modified Capabilities

<!-- None. subagent-definitions requirements are unchanged: fork mode is additive
     behavior owned by the new capability, not a change to existing requirements. -->

## Impact

- **Code:** `src/config/schemas/agent.js` (new schema key), `config.yaml` (documented default), `src/agent/agentDefinitions.js` (three `AGENT_CONFIGS` entries + `createAgentDefinition`), `src/agent/deepAgents.js` (`createSubagentDefinitions` gating).
- **Dependencies:** deepagents `^1.18.0` — already pinned; fork mode available since v1.13.3 (beta upstream, stable in practice).
- **Behavior:** Default behavior is unchanged — with no config change all subagents remain isolated.
- **Trade-offs (SDK-documented):** fork mode breaks prompt-cache prefixes, forked subagents cannot call `task` (no nested delegation), history is compacted before inheritance. Permissions deny rules are inherited by the SDK; fork-mode subagents gain no broader permissions than the parent.

## Non-goals

- Changing the context mode of the other nine subagents.
- Per-agent fork overrides (a single global flag is specified; per-agent can layer later).
- Async (Agent Protocol) subagents — `createAsyncSubagentDefinitions` already handles its own `mode` field.
- Integration tests against a live model — inheritance semantics are the SDK's responsibility; madz tests verify passthrough and gating.