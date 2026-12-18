# Tasks

## 1. Wire the skills middleware into subagent definitions

- [x] 1.1 Add a `sources` parameter to `createSubagentDefinitions` in `src/agent/deepAgents.js` (defaulting to `[]`) and update its JSDoc, then verify the function signature accepts it without breaking existing callers
- [x] 1.2 In `createSubagentDefinitions`, add `createSkillsMiddleware({ registry, sources, tools: filteredTools })` to each subagent's `middleware` array alongside `createEvictionAwareFilesystemMiddleware`, guarded by `sources.length > 0`, and verify the existing `createSubagentDefinitions tool visibility` tests still pass
- [x] 1.3 In `createDeepAgentsOrchestrator`, pass `skillPaths` as the new `sources` argument to `createSubagentDefinitions`, and verify the orchestrator still builds

## 2. Add tests

- [x] 2.1 Add a unit test in `tests/unit/deepAgents.test.js` asserting each subagent definition's `middleware` array includes exactly one entry named `SkillsMiddleware` when sources are provided, and verify the test passes
- [x] 2.2 Add a unit test asserting the subagent skills middleware is wired with the subagent's own tools (the `tools` resolver), and verify the test passes

## 3. Verify

- [x] 3.1 Run `npm run lint` and verify it passes
- [x] 3.2 Run the tests covering the changed files (`tests/unit/deepAgents.test.js`, `tests/unit/skillsMiddleware.test.js`) and verify they pass
- [x] 3.3 Run `npm run coverage` and verify coverage is maintained
