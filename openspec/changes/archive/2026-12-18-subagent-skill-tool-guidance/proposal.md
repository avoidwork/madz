# Proposal

## Why

Subagents carry the `skill` tool in their tool list but are never instructed to use it. The skills system prompt (`SKILLS_SYSTEM_PROMPT`) that directs agents to the `skill` tool instead of `read_file` is injected only into the orchestrator's middleware, not into subagent middleware. As a result subagents fall back to reading `SKILL.md` from disk, which fails in a project context.

## What Changes

- Wire `createSkillsMiddleware` into each sync subagent's `middleware` array in `createSubagentDefinitions` (`src/agent/deepAgents.js`), alongside the existing `createEvictionAwareFilesystemMiddleware`.
- Pass the subagent's own `filteredTools` (not the orchestrator's) as the `tools` resolver so `include_tools` disclosure works per-subagent.
- Thread the discovered skill source paths (`skillPaths`) into `createSubagentDefinitions` as a new `sources` parameter (defaulting to `[]` for backward compatibility).
- Add the skills middleware only when skills are configured, mirroring the orchestrator's `skillPaths.length > 0` guard.
- Add a unit test asserting each subagent definition carries exactly one `SkillsMiddleware` entry wired with the subagent's own tools.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `subagent-definitions`: The "Subagent Definition Framework" requirement is extended so each generated subagent definition SHALL also carry the skills middleware in its `middleware` array, directing the subagent to the `skill` tool.

## Impact

- `src/agent/deepAgents.js` — `createSubagentDefinitions` gains a `sources` parameter and adds `createSkillsMiddleware` to each subagent's `middleware` array; `createDeepAgentsOrchestrator` passes `skillPaths` as the new `sources` argument.
- `tests/unit/deepAgents.test.js` — new tests for the skills middleware wiring.
- No changes to `src/agent/skillsMiddleware.js` or `src/tools/index.js`.

## Non-goals

- No change to the orchestrator's own skills middleware wiring.
- No change to async subagent definitions (remote agents must not carry middleware).
- No change to the `skill` tool's classification or availability.
