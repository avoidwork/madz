# Tasks

## 1. Decouple context-window compaction from the token budget

- [ ] 1.1 In `src/provider/tokenBudgetMiddleware.js`, change `createTokenBudgetMiddleware()` so it always returns a middleware object instead of `null` when `maxTokensMinute` is `0`/unset. The middleware's `wrapModelCall` must skip budget reservation (reserve/reconcile/release and 429 retry) when `maxTokensMinute <= 0`, but still detect and handle 400 context-window errors unconditionally. Verify by running the token-budget middleware unit tests.
- [ ] 1.2 In `src/agent/deepAgents.js`, ensure the context-window middleware is always present in the agent's middleware stack, while keeping the token-budget enforcement conditional on `maxTokensMinute > 0`. Verify the agent middleware assembly still registers the middleware and `compactOnContextWindowExceeded` is wired to `compactRequest`.

## 2. Regression test

- [ ] 2.1 In `tests/unit/provider/tokenBudgetMiddleware.test.js`, update the factory tests that assert `createTokenBudgetMiddleware({maxTokensMinute:0})` returns `null` to reflect the new contract (the middleware is always returned; budget enforcement is conditional). Verify the updated tests pass.
- [ ] 2.2 Add a regression test that constructs the middleware with `maxTokensMinute: 0` and an `onContextWindowExceeded` callback, drives a 400 context-window error, and asserts the callback fires and the request is re-sent. Also assert the token-budget throttle is not enforced when disabled. Verify the new test passes.

## 3. Verification

- [ ] 3.1 Run `npm run test` and `npm run coverage` to confirm no regressions. Verify all tests pass and coverage is maintained.
