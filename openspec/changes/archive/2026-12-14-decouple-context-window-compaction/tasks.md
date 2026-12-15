# Tasks

## 1. Decouple context-window compaction from the token budget

- [x] 1.1 In `src/provider/tokenBudgetMiddleware.js`, replace the early `return null` with a `budgetEnabled` boolean; conditionally create the budget instance
- [x] 1.2 Guard all budget operations (`reserve`, `reconcile`, `release`, `estimateCost`, `budget.current()`) with `if (budget)`
- [x] 1.3 Update JSDoc to reflect the new return contract (always non-null)

## 2. Wire the handler unconditionally

- [x] 2.1 In `src/agent/deepAgents.js`, replace the conditional spread with a direct middleware reference
- [x] 2.2 Update the comment above the middleware creation to reflect the new behavior

## 3. Add regression tests

- [x] 3.1 Update factory tests to assert non-null return when `maxTokensMinute` is 0 or absent
- [x] 3.2 Add test: 400 context-window error triggers compaction and re-send with `maxTokensMinute: 0`
- [x] 3.3 Add test: no budget charged when `maxTokensMinute: 0`
- [x] 3.4 Add test: 429 retry works with `maxTokensMinute: 0`

## 4. Verify

- [x] 4.1 Run `node --test tests/unit/provider/tokenBudgetMiddleware.test.js` — 33/33 pass
- [x] 4.2 Run `npm run lint` — clean