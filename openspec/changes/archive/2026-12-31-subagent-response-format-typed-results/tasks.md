# Tasks

## 1. Response schemas in agentDefinitions.js

- [x] 1.1 Define Zod response schemas for the five analytical subagents (`security-audit`, `code-review`, `performance`, `testing`, `debug`) in `src/agent/agentDefinitions.js`, each a `z.object({...})` with a required `summary` string plus domain-specific fields, wrapped with langchain's `toolStrategy`. Verify: `node -e` import of the module succeeds and each schema parses a representative payload.
- [x] 1.2 Attach each schema to its `AGENT_CONFIGS` entry as `responseFormat` and extend `createAgentDefinition()` to carry `responseFormat` through onto the built agent definition only when present. Verify: `getAllAgents()` returns the five analytical agents with `responseFormat` and the other seven without the key (unit test in `tests/unit/agentDefinitions.test.js`).

## 2. Passthrough and validation in deepAgents.js

- [x] 2.1 Validate and pass through `responseFormat` in `createSubagentDefinitions()` (`src/agent/deepAgents.js`): valid schemas (Zod/Standard/JSON schema or strategy instances) are attached to the definition; anything else throws an error naming the offending agent. Verify: unit tests in `tests/unit/deepAgents.test.js` — passthrough for exactly the five analytical agents, absence for the rest, and invalid-schema rejection.

## 3. Typed-results integration test

- [x] 3.1 Add an integration-style test verifying typed results flow through the definition pipeline: each analytical subagent's `responseFormat` parses a representative structured payload for its domain and rejects a malformed payload. Verify: the new test passes under `node --test` alongside the existing suites in the touched files.

## Workflow follow-up

- Run the scoped test files, `npm run lint`, and the app-start check per the pipeline.
- Archive the change and push per the pipeline.