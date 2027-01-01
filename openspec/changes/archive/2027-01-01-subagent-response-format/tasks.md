# Tasks

## 1. Definition shape and boundary validation

- [x] 1.1 Add optional `responseFormat` support to subagent definitions in `src/agent/agentDefinitions.js` (AGENT_CONFIGS entries may carry a `responseFormat` Zod schema, retained on the generated definition) plus a `SubagentResponseFormatError` domain error class per AGENTS.md §3.3; verify with a unit test that a definition with and without `responseFormat` is accepted and the schema is retained
- [x] 1.2 Wire `responseFormat` through `createSubagentDefinitions()` in `src/agent/deepAgents.js` onto the deepagents `SubAgent` spec (native structured-output path: validated structured response JSON-serialized to the orchestrator), and wrap the dispatch boundary so a validation failure surfaces as `SubagentResponseFormatError` naming the failing field path (never raw text); verify with unit tests covering conforming output, non-conforming output, nested failure path, valid-JSON-wrong-shape, and reject-everything schema
- [x] 1.3 Verify the no-`responseFormat` path is unchanged (free text returned as today) with a unit test

## 2. Integration and verification

- [x] 2.1 Add an integration test dispatching a task to a subagent with `responseFormat` and verify the orchestrator receives the structured object, not a string
- [x] 2.2 Run the scoped unit/integration tests, `npm run lint`, and `npm run coverage`; verify all pass