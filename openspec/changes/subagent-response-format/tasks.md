# Tasks

## 1. Definition shape and boundary validation

- [ ] 1.1 Add optional `responseFormat` support to subagent definitions in `src/agent/agentDefinitions.js` (and a `SubagentResponseFormatError` domain error class per AGENTS.md §3.3); verify with a unit test that a definition with and without `responseFormat` is accepted and the schema is retained
- [ ] 1.2 Implement boundary validation in `src/agent/deepAgents.js`: parse the subagent's final output as JSON and validate against `responseFormat` when present; on success return the parsed object, on failure throw `SubagentResponseFormatError` naming the failing field path (never pass raw text through); verify with unit tests covering conforming output, non-conforming output, nested failure path, valid-JSON-wrong-shape, and reject-everything schema
- [ ] 1.3 Verify the no-`responseFormat` path is unchanged (free text returned as today) with a unit test

## 2. Integration and verification

- [ ] 2.1 Add an integration test dispatching a task to a subagent with `responseFormat` and verify the orchestrator receives the structured object, not a string
- [ ] 2.2 Run the scoped unit/integration tests, `npm run lint`, and `npm run coverage`; verify all pass