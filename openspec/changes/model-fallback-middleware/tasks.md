# Tasks

## 1. Config schema

- [ ] 1.1 Create `src/config/schemas/fallbackModels.js` exporting `FallbackModelsSchema` (ordered array of `provider:model` strings, regex-validated, default `[]`) and `src/config/schemas/subAgentsFallbackModels.js` exporting `SubAgentsFallbackModelsSchema` (record keyed by subagent name, default `{}`); wire both into `ConfigSchema` in `src/config/config.js` and re-export from `src/config/schemas/index.js`. Verify: `node -e` parse of a valid config succeeds and a malformed entry (`"gpt-4o"`, `":model"`, `"provider:"`) is rejected.
- [ ] 1.2 Add unit tests `tests/unit/config/schemas/fallbackModels.test.js` covering valid chains, order preservation, malformed entries, empty/absent defaults, and per-subagent override validation (including explicit empty list vs absent key). Verify: `node --test tests/unit/config/schemas/fallbackModels.test.js` passes.

## 2. Per-subagent fallback wiring

- [ ] 2.1 In `createSubagentDefinitions()` (`src/agent/deepAgents.js`), attach a per-subagent `createModelFallbackMiddleware` instance when `config.subAgentsFallbackModels[agentDef.name]` is a non-empty list; skip when the key is absent (inherit) or the list is empty (explicit disable). Verify: existing agent unit tests still pass and the new behavior is covered by 2.2.
- [ ] 2.2 Add unit tests `tests/unit/agent/subagentFallback.test.js` covering: override present → subagent middleware array contains a fallback middleware; override empty → none; key absent → none. Verify: `node --test tests/unit/agent/subagentFallback.test.js` passes.

## 3. Integration coverage

- [ ] 3.1 Add `tests/integration/modelFallback.test.js` mocking a primary provider failure (HTTP 500) and asserting transparent fallback to the next model, plus edge cases: all fallbacks exhausted (last error propagated, error logged) and a fallback model also failing. Verify: `node --test tests/integration/modelFallback.test.js` passes.

## 4. Verification

- [ ] 4.1 Run the full relevant test set (config, agent, provider, integration fallback tests) and `npm run lint`; verify all pass.

## Workflow follow-up

- Archive the change with spec sync (handled by the create-feature pipeline).