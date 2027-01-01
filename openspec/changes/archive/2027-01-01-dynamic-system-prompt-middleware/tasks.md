# Tasks: dynamic-system-prompt-middleware

## 1. Implementation

- [x] 1.1 Create `src/agent/middleware/dynamicSystemPrompt.js` with `createDynamicSystemPromptMiddleware({ build, inputs })` factory. Implement `wrapModelCall` with shallow-equality input fingerprinting, caching, validation (reject empty/non-string), and error propagation. Verify: module exports the factory and the middleware has name `DynamicSystemPromptMiddleware`.

- [x] 1.2 Create `tests/unit/agent/dynamicSystemPrompt.test.js` with unit tests covering: prompt rebuilt on input change, prompt cached when inputs unchanged, empty string rejected, non-string rejected, builder exception propagates, builder exception does not poison cache. Verify: `node --test tests/unit/agent/dynamicSystemPrompt.test.js` passes.

## 2. Verification

- [x] 2.1 Run lint on the new files: `npx oxlint src/agent/middleware/dynamicSystemPrompt.js tests/unit/agent/dynamicSystemPrompt.test.js && npx oxfmt src/agent/middleware/dynamicSystemPrompt.js tests/unit/agent/dynamicSystemPrompt.test.js --check`. Verify: no lint errors.

## Workflow follow-up

- Archive the OpenSpec change after implementation and tests pass.