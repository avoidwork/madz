# Tasks

## 1. Create the context-window middleware module

- [ ] 1.1 Create `src/provider/contextWindowMiddleware.js` exporting `createContextWindowMiddleware({ onContextWindowExceeded })` and `isContextWindowError`. The middleware detects 400 context-window errors, invokes `onContextWindowExceeded(err, request)`, honors a rebuilt request (with `messages` and optional `stateUpdate`), re-sends once (`CONTEXT_RETRIES = 1`), and returns a `Command` carrying `stateUpdate` on success. Verify by running the migrated unit tests in `tests/unit/provider/contextWindowMiddleware.test.js`.

## 2. Decouple the token-budget middleware

- [ ] 2.1 Remove the 400 context-window compaction path from `createTokenBudgetMiddleware` in `src/provider/tokenBudgetMiddleware.js`, keeping only budget enforcement and 429 rate-limit retry. Remove the now-unused `Command` import and `isContextWindowError` reference. Verify by running `tests/unit/provider/tokenBudgetMiddleware.test.js` and confirming no 400-compaction tests remain there.

## 3. Wire the middleware in the orchestrator

- [ ] 3.1 In `src/agent/deepAgents.js`, import `createContextWindowMiddleware` and always register it in the middleware stack (unconditionally), wiring the existing `compactOnContextWindowExceeded` callback. Keep the token-budget middleware conditionally registered only when `maxTokensMinute > 0`. Ensure the context-window middleware is innermost relative to the token budget. Verify by running `tests/unit/deepAgents.test.js`.

## 4. Migrate and add tests

- [ ] 4.1 Create `tests/unit/provider/contextWindowMiddleware.test.js` covering: invokes `onContextWindowExceeded` and re-sends once on a 400 context-window error; passes error+request to the callback; does not compact a non-context 400; re-sends the rebuilt request and persists `stateUpdate` via a `Command`; surfaces the error when the retry also fails; and fires regardless of `maxTokensMinute` (0/unset). Verify by running the new test file.
- [ ] 4.2 Update `tests/unit/provider/tokenBudgetMiddleware.test.js` to remove the migrated 400-compaction tests and any now-unused imports (`Command`, `isCommand`). Verify by running the updated test file.

## 5. Integration verification

- [ ] 5.1 Run the full unit test suite for the changed modules (`tests/unit/provider/contextWindowMiddleware.test.js`, `tests/unit/provider/tokenBudgetMiddleware.test.js`, `tests/unit/deepAgents.test.js`) and verify all pass. Run `npm run lint` and verify no lint errors.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
