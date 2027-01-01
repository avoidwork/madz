# Tasks

## 1. Interpreter subagent option builder

- [ ] 1.1 Create `src/agent/interpreterSubagents.js` exporting `buildInterpreterSubagentOptions(config, subagentNames)` and `DEFAULT_INTERPRETER_SUBAGENT_CONCURRENCY = 8`: validates `agent.interpreterSubagents` (allowlist: array of non-empty unique strings matching configured subagent names) and `agent.interpreterSubagentConcurrency` (positive integer), returns `{ subagents: true, maxSubagentConcurrency }`. Verify: `node -e` smoke import succeeds; unit tests in 1.2 pass.
- [ ] 1.2 Add `tests/unit/agent/interpreterSubagents.test.js` (node:test + node:assert, dynamic import per project convention) covering: defaults when unconfigured; allowlist filtering accepts configured names and rejects unknown ones; invalid concurrency (0, -1, 1.5, "8") throws; invalid allowlist (empty string, duplicate, non-string) throws. Verify: `node --test tests/unit/agent/interpreterSubagents.test.js` green.

## 2. Allowlist enforcement middleware

- [ ] 2.1 Add `createInterpreterAllowlistMiddleware(config, subagentNames)` to `src/agent/interpreterSubagents.js`: when an allowlist is configured, intercepts `task` tool calls whose `subagent_type` is outside the allowlist and rejects them with a structured error before dispatch; no-op when no allowlist is configured. Verify: unit tests in 2.2 pass.
- [ ] 2.2 Extend `tests/unit/agent/interpreterSubagents.test.js` with allowlist middleware tests: allowlisted dispatch passes through; non-allowlisted dispatch is rejected with a clear error; unconfigured allowlist passes everything through. Verify: `node --test tests/unit/agent/interpreterSubagents.test.js` green.

## 3. Wire the bridge into the orchestrator

- [ ] 3.1 In `src/agent/deepAgents.js`, replace `createCodeInterpreterMiddleware()` with `createCodeInterpreterMiddleware(buildInterpreterSubagentOptions(config, subagentNames))` where `subagentNames` derives from `allSubagentDefinitions`; register the allowlist middleware alongside it; add a wiring-site comment documenting the five orchestration patterns. Verify: `npm run lint` green; agent construction path imports cleanly (`node --input-type=module -e "import('./src/agent/deepAgents.js')"`).
- [ ] 3.2 Verify the deepagents `task` tool is visible to the code-interpreter middleware's `wrapModelCall` (`findTaskTool`); if not, add `"task"` to `ORCHESTRATOR_TOOLS` in `src/tools/index.js`. Verify: inspection of deepagents tool injection or a unit assertion that the orchestrator tool surface includes `task`.

## 4. Verification

- [ ] 4.1 Run the full unit suite and lint: `npm test` and `npm run lint` green with maintained coverage. Verify: both commands exit 0.

## Workflow follow-up

- Archive this change via the openspec-archive-change workflow after implementation and audit pass.