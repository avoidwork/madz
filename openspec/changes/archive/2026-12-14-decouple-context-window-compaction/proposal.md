# Proposal

## Why

The reactive context-window compaction safety net (`onContextWindowExceeded`) is bundled inside the token-budget middleware, which returns `null` when `maxTokensMinute` is `0` or unset — the default for every provider in `config.yaml`. The compaction path exists and is functional, but it is never registered, making it dead code in the default configuration. Long-running sessions fail with a "prompt exceeds the context window" error instead of silently compacting and re-sending.

## What Changes

- `createTokenBudgetMiddleware()` in `src/provider/tokenBudgetMiddleware.js` always returns a middleware. Budget enforcement (reserve/reconcile/release) is conditional on `maxTokensMinute > 0`; context-window error handling and 429 retries are always active.
- `src/agent/deepAgents.js` removes the conditional spread — the middleware is always included in the agent's middleware stack.
- Regression tests added for context-window compaction and 429 retry with `maxTokensMinute: 0`.

## Capabilities

### Modified Capabilities

- `provider-token-budget`: The middleware is now always registered; budget enforcement is decoupled from context-window compaction.

## Impact

- `src/provider/tokenBudgetMiddleware.js` — factory function and wrapModelCall logic.
- `src/agent/deepAgents.js` — middleware registration (line 582).
- `tests/unit/provider/tokenBudgetMiddleware.test.js` — updated factory tests, 3 new regression tests.
- No config schema changes.
- No changes to the compaction path itself (`compactRequest` / `compactContext`).

## Non-goals

- No changes to the error detection regex (`isContextWindowError`).
- No changes to the compaction logic.
- No changes to how the token budget is enforced when active.