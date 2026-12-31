# Tasks

## 1. Config schema

- [x] 1.1 Create `src/config/schemas/callLimits.js` exporting `CallLimitsSchema` (`modelRunLimit`/`toolRunLimit` required positive integers, `modelThreadLimit`/`toolThreadLimit` optional positive integers) with JSDoc. Verify: `node -e "import('./src/config/schemas/callLimits.js').then(m => console.log(Object.keys(m)))"` lists `CallLimitsSchema`.
- [x] 1.2 Register `callLimits: CallLimitsSchema.default({})` on `ConfigSchema` in `src/config/config.js` and re-export `CallLimitsSchema`. Verify: `node -e "import('./src/config/config.js').then(m => console.log(!!m.ConfigSchema.parse({}).callLimits))"` prints `true`.
- [x] 1.3 Add a documented `callLimits` block to `config.yaml` in alphabetical position (commented defaults matching the schema). Verify: `npm run test` config tests pass and `loadConfig().callLimits` is defined.

## 2. Middleware registration

- [x] 2.1 Add exported pure helper `buildCallLimitMiddlewares(callLimits, checkpointer)` in `src/agent/deepAgents.js`: imports `modelCallLimitMiddleware`/`toolCallLimitMiddleware` from `langchain`; returns `[]` when no limits configured; passes `threadLimit` only when `checkpointer` is truthy. Verify: unit tests in 3.x pass.
- [x] 2.2 Wire the helper into `createDeepAgentsOrchestrator`: spread its result into the `createDeepAgent` middleware array after `tokenBudgetMiddleware`. Verify: `npm run lint` passes and the orchestrator module imports cleanly.

## 3. Unit tests

- [x] 3.1 Create `tests/unit/agent/callLimits.test.js` covering: schema validation (valid parse, non-positive/non-integer rejection, default empty), helper construction (options derived from config, empty array when unconfigured), and checkpointer gating (threadLimit present only with checkpointer, for both model and tool limits). Verify: `node --test tests/unit/agent/callLimits.test.js` passes.

## 4. Verification

- [x] 4.1 Run `npm run test`, `npm run lint`, and `npm run coverage`; confirm all exit 0. Verify: script exit codes.
- [x] 4.2 Verify the app starts: `npm start` under a 10s timeout exits without crashing. Verify: no unhandled error output.

## Workflow follow-up

- Archive the change via `openspec archive call-limit-middleware --yes` (sync delta specs).
- Update the PR title/description and post audit results.