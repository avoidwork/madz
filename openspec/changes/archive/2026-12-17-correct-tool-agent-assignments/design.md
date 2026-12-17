# Design

## Context

See proposal.md - Why. The `TOOL_CLASSIFICATIONS` map in `src/tools/index.js` is the single source of truth for which tools each agent type receives. It is consumed by `getToolsForAgentTypes(agentTypes, tools)`, which `createSubagentDefinitions()` in `src/agent/deepAgents.js` calls for each agent definition from `AGENT_CONFIGS` in `src/agent/agentDefinitions.js`. The orchestrator tool set (`ORCHESTRATOR_TOOLS`) is sound and requires no change.

## Goals / Non-Goals

- **Goals:** Correct the per-agent tool assignments so each subagent receives the tools required by its documented role. Add the base toolset to `textEditor`, `seoAnalyst`, and `translator`; add `web` to `seoAnalyst`; add `process` and `git` to `testing` and `security-audit`; remove `performance` from `calendar`.
- **Non-Goals:** No changes to `ORCHESTRATOR_TOOLS`, `TOOL_PERMISSIONS`, agent definitions, or the tool flow in `deepAgents.js`.

## Decisions

- **Data-only correction in `TOOL_CLASSIFICATIONS`.** The change is purely additive/removal within the classification map. No new logic, no new modules, no changes to the filtering function. This keeps the change minimal and backward-compatible.
- **Base toolset reuse.** The `file`, `clarify`, `date`, `memory`, `todo`, and `discovery` tools are already classified for the standard subagent set. Adding the three under-provisioned agents to each of these entries reuses the existing classification rather than introducing a new abstraction.
- **`web` for `seoAnalyst`.** The seoAnalyst description includes SERP analysis, which requires web search. Adding `seoAnalyst` to the `web` classification grants it the search capability.
- **`process` and `git` for `testing` and `security-audit`.** Both agents must run commands and inspect the repo. Adding `testing` and `security-audit` to the `process` and `git` classifications grants them these capabilities.
- **Remove `performance` from `calendar`.** The performance agent has no use for a calendar tool. Removing it from the `calendar` classification prevents the tool from being surfaced to that agent.

## Risks / Trade-offs

- [Duplicate entries] → Ensure each agent type is added exactly once per tool classification; no duplicates.
- [Unintended tool exposure] → The change only adds tools to agents that need them and removes one from an agent that does not; no other agent's toolset changes.
- [Test drift] → The existing `tests/unit/tools_orchestrator.test.js` must be extended to assert the corrected assignments, and the full suite must still pass.

## Migration Plan

No migration. The change is a data correction in the classification map and takes effect on the next agent creation.

## Open Questions

None.
