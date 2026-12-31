# Proposal

## Why

Five of madz's twelve subagents — `security-audit`, `code-review`, `performance`, `testing`, and `debug` — are analytical: their deliverable is a set of findings the orchestrator must act on. Today they return free-text prose reports, forcing the orchestrator to re-parse narrative text to extract severities, locations, and recommendations. The deepagents library already supports a `responseFormat` field on `SubAgent` specs that compiles the subagent with schema-validated structured output; madz simply does not use it.

## What Changes

- Define Zod response schemas for the five analytical subagents in `src/agent/agentDefinitions.js`, wrapped with langchain's `toolStrategy` (provider-agnostic structured output via function calling).
- Attach each schema to its `AGENT_CONFIGS` entry as a `responseFormat` field; extend `createAgentDefinition()` to carry `responseFormat` through onto the built agent definition (only when present).
- Validate `responseFormat` in `createSubagentDefinitions()` (`src/agent/deepAgents.js`) so an invalid schema is rejected loudly at definition-build time instead of silently degrading to free text.
- Add unit tests for schema presence/absence per agent, schema passthrough through `createSubagentDefinitions()`, invalid-schema rejection, and typed-result parsing.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `subagent-definitions`: analytical subagent definitions SHALL carry a `responseFormat` structured-output schema; non-analytical definitions SHALL NOT carry the key; invalid schemas SHALL be rejected at definition-build time.

## Impact

- **Code:** `src/agent/agentDefinitions.js` (schemas + config entries + `createAgentDefinition` passthrough), `src/agent/deepAgents.js` (`createSubagentDefinitions` validation/passthrough). No changes to `src/tools/index.js` or prompt files.
- **Dependencies:** none new — `zod` (^4.6.7) and `langchain` (`toolStrategy`) are already dependencies; deepagents' installed version supports `SubAgent.responseFormat`.
- **Behavior:** analytical subagents return schema-validated objects to the orchestrator instead of prose; non-analytical subagents are unchanged.

## Non-goals

- Typed results for non-analytical subagents (`coding`, `search`, `research`, `documentation`, `textEditor`, `seoAnalyst`, `translator`) — their deliverables are documents or edits, not structured findings.
- Async (remote) subagent definitions — out of scope.
- Changes to subagent prompt files or the `task` tool description.
- Live-model integration tests — verification is schema-level and definition-level only.