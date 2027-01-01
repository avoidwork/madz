# Tasks

## 1. Factory Function

- [ ] 1.1 Add `createCompiledSubagentDefinition({ name, description, graph, mode })` to `src/agent/deepAgents.js`. Validate: `name` and `description` are non-empty strings, `graph` is truthy, no `prompt`/`systemPrompt` field present. Throw `TypeError` on invalid input. Return `{ name, description, runnable: graph, ...(mode ? { mode } : {}) }`. Apply fork-mode stripping when `config.agent?.subagentForkMode` is falsy and `mode === "fork"`. Export the function. Verify: `node --test tests/unit/agent/compiledSubagent.test.js` passes.

## 2. Unit Tests

- [ ] 2.1 Create `tests/unit/agent/compiledSubagent.test.js` covering: valid definition returns correct shape, missing name throws TypeError, missing description throws TypeError, missing graph throws TypeError, both prompt and graph throws TypeError, fork mode stripped when toggle off, fork mode preserved when toggle on, mode omitted when not provided. Verify: `node --test tests/unit/agent/compiledSubagent.test.js` passes.

## 3. Orchestrator Integration

- [ ] 3.1 In `createDeepAgentsOrchestrator()`, accept an optional `compiledDefinitions` parameter (default `[]`). Merge it into `allSubagentDefinitions` before passing to `createDeepAgent()`. Skip the empty-interruptOn validation for compiled definitions (they don't carry `tools`). Verify: existing orchestrator tests still pass; `node --test tests/unit/agent/` passes.

## 4. Lint and Full Test Verification

- [ ] 4.1 Run `npm run lint` and `node --test tests/unit/agent/` in the worktree. Confirm no errors.