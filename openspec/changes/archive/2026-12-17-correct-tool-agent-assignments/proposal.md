# Proposal

## Why

Several subagents in `src/tools/index.js` (`TOOL_CLASSIFICATIONS`) are missing tools they need to perform their documented roles, and one agent carries a tool it has no use for. The `textEditor`, `seoAnalyst`, and `translator` agents carry only `skill` (and `code` for `seoAnalyst`), leaving them unable to read/write files, track tasks, or manage context. The `testing` and `security-audit` agents lack `process` and `git`, which they need to run the suite and inspect the repo. The `performance` agent is incorrectly granted `calendar`. This misalignment degrades each agent's ability to fulfill its description.

## What Changes

- Add the base toolset (`file`, `clarify`, `date`, `memory`, `todo`, `discovery`) to the `textEditor`, `seoAnalyst`, and `translator` agent classifications.
- Add `web` to the `seoAnalyst` agent classification (its description includes SERP analysis, which requires web search).
- Add `process` and `git` to the `testing` agent classification.
- Add `process` and `git` to the `security-audit` agent classification.
- Remove `performance` from the `calendar` tool classification.
- Extend `tests/unit/tools_orchestrator.test.js` to assert the corrected assignments.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `agent-tool-assignment`: The tool-to-agent assignment map is corrected so each subagent receives the tools required for its documented role. This updates the "Subagents SHALL have execution tools for task completion" requirement to reflect the corrected per-agent tool sets.

## Impact

- `src/tools/index.js` — `TOOL_CLASSIFICATIONS` map (data-only correction).
- `tests/unit/tools_orchestrator.test.js` — new assertions.
- No changes to `ORCHESTRATOR_TOOLS`, `TOOL_PERMISSIONS`, or the tool flow in `src/agent/deepAgents.js`.

## Non-goals

- No changes to `ORCHESTRATOR_TOOLS` or `TOOL_PERMISSIONS`.
- No changes to agent definitions in `src/agent/agentDefinitions.js`.
- No changes to the tool flow in `src/agent/deepAgents.js`.
