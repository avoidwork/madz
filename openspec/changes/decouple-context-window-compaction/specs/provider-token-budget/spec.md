# Spec Delta: provider-token-budget

## Modified Requirement

The `TokenBudget` middleware is always registered in the agent's middleware stack. Budget enforcement is conditional on `maxTokensMinute > 0`; context-window error handling and 429 retries are unconditional.

### Before

- `createTokenBudgetMiddleware()` returns `null` when `maxTokensMinute <= 0`.
- The middleware is spread into the stack only when non-null.
- Context-window compaction is dead code in the default configuration.

### After

- `createTokenBudgetMiddleware()` always returns a middleware object.
- The middleware is always included in the stack.
- When `maxTokensMinute <= 0`: no budget reservation is made; context-window compaction and 429 retries remain active.
- When `maxTokensMinute > 0`: behavior is unchanged (budget enforcement + context-window handling + 429 retries).