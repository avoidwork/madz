# Proposal

## Why

madz hardcodes `generalPurposeAgent: false` in the `createDeepAgent` call,
disabling deepagents' auto-injected `general-purpose` catch-all subagent.
Open-ended tasks that don't match any specialized agent (ad-hoc research, quick
calculations, format conversions) then have no delegation target — the
orchestrator must handle them itself, consuming its own context, or fail to
delegate. Users who want that safety net should be able to opt in.

## What Changes

- Add a boolean config flag `agent.generalPurposeAgent` (default `false`) to
  the agent config schema, validated like all other agent keys and documented
  in `config.yaml`.
- Pass the flag through to `createDeepAgent` instead of the hardcoded `false`.
  When enabled, the deepagents library injects the `general-purpose` subagent
  with the orchestrator's model, tools, backend, and permissions.
- Include `general-purpose` in the subagent names list when the flag is on, so
  the interpreter allowlist (`agent.interpreterSubagents`) accepts it.
- No behavior change when the flag is off or absent (default preserves today's
  strict tool governance).

## Capabilities

### New Capabilities

- `general-purpose-subagent`: The opt-in `agent.generalPurposeAgent` flag, its
  default-off semantics, passthrough to the deepagents SDK, and its interaction
  with the interpreter subagent allowlist.

### Modified Capabilities

<!-- None — no existing capability's requirements change. -->

## Impact

- `src/config/schemas/agent.js` — new `generalPurposeAgent` field on
  `AgentSchema`.
- `src/agent/deepAgents.js` — config-driven flag at the `createDeepAgent` call;
  conditional `general-purpose` inclusion in `subagentNames`.
- `config.yaml` — documented flag with default `false`.
- `tests/unit/agent/` — new unit tests following the fork-mode test pattern.
- No new dependencies; deepagents 1.17.0+ already provides the subagent.

## Non-goals

- Customizing the general-purpose subagent's tool set beyond the library
  default (the library injects it with the orchestrator's effective tools and
  merged middleware).
- Per-subagent `interruptOn` overrides (tracked separately, issue #2873).
- Changing default behavior — the flag defaults to `false` and existing
  configurations parse and run unchanged.