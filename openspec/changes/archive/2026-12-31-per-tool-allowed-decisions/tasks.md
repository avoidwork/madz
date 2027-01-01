# Tasks

## 1. Configuration Schema

- [x] 1.1 Add `interruptOn` to `AgentSchema` in `src/config/schemas/agent.js`: record of tool name → `boolean | { allowedDecisions: non-empty array of approve|edit|reject|respond, description?: string, rejectionMessage?: string }`, default `{}`. Verify: new unit tests in `tests/unit/config/` (or existing schema test location) covering valid boolean/object entries, invalid decision type rejection, and empty-array rejection.
- [x] 1.2 Export/verify the schema is reachable through `src/config/schemas/index.js` so `loadConfig()` parses the section. Verify: `loadConfig()` returns `agent.interruptOn` defaulting to `{}`.

## 2. HITL Middleware Builder

- [x] 2.1 Create `src/agent/hitlMiddleware.js` exporting `buildHitlMiddleware(config, toolNames)`: returns `null` for empty config; validates tool names against `toolNames` (warn + skip unknown); maps `rejectionMessage` fallback into the langchain `humanInTheLoopMiddleware` config; returns the middleware instance. Verify: unit tests in `tests/unit/agent/hitlMiddleware.test.js` covering empty config → null, unknown tool → warn + skip, valid config → instance with mapped `interruptOn`, and rejection-message fallback behavior.

## 3. Orchestrator Wiring

- [x] 3.1 Register the HITL middleware in `createDeepAgentsOrchestrator` (`src/agent/deepAgents.js`): build from `config.agent.interruptOn` and the orchestrator tool names, spread into the `middleware` array before `summarizationMiddleware`. Verify: orchestrator builds with a configured `interruptOn` (unit test or build smoke check); unconfigured path unchanged (existing tests pass).

## 4. Stream Classification

- [x] 4.1 Extend `surfaceInterrupt` in `src/stream/interrupt.js` to classify tool-approval payloads (value carrying `actionRequests` array) and emit `{ type: "toolApproval", actionRequests, reviewConfigs, interruptId }`; clarify payloads keep the existing `clarify` event. Verify: extend `tests/unit/stream/interrupt.test.js` with tool-approval, batched-action-request, and clarify-unchanged cases; all pass.

## 5. Resume Plumbing

- [x] 5.1 Extend the resume path so structured decision payloads work: `resumeProvider` in `index.js` accepts a decision payload object alongside plain strings (pass-through to `Command({ resume })`); add a decision-validation helper (e.g. in `src/stream/interrupt.js` or a small `src/shared/` module) that checks each decision type against the matching `reviewConfigs[].allowedDecisions` and refuses disallowed types. Verify: unit tests covering allowed vs disallowed decision types and plain-string clarify resume unchanged.
- [x] 5.2 Wire the TUI: handle the `toolApproval` event in `src/tui/conversationArea.js` — surface the pending action(s) and allowed decisions, arm a pending-approval ref, parse the next input as `approve` / `reject [message]` / `respond <text>` / `edit <json>`, validate against allowed decisions, resume with the structured payload, and clear the pending state on resume, ESC interrupt, and new session. Verify: unit tests for the decision parsing/validation helper; existing clarify/TUI tests pass unchanged.

## 6. Verification

- [x] 6.1 Run the changed-file tests, `npm run lint`, and `timeout 10 npm start` in the worktree; all pass with no regressions in the clarify/interrupt suites.

## Workflow follow-up

- Archive the change with delta specs synced into `openspec/specs/`.