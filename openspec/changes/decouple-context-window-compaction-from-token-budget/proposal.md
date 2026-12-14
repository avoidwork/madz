# Proposal

## Why

When a provider returns a context-window-exceeded error (e.g. "prompt exceeds the context window"), the harness should silently execute /compact and re-send rather than surfacing the error to the user. Today the reactive compaction handler (`onContextWindowExceeded`) is bundled inside the token-budget middleware, which is only registered when `maxTokensMinute > 0`. Since all providers default to `maxTokensMinute: 0`, the middleware is never registered and the safety net is dead code in the default configuration.

## What Changes

- Decouple context-window compaction from the token budget so it fires regardless of the `maxTokensMinute` setting.
- `createTokenBudgetMiddleware()` no longer returns `null` when `maxTokensMinute` is `0`/unset in a way that drops context-window handling; it always returns a middleware that handles 400 context-window errors unconditionally.
- Token-budget enforcement (reserve/reconcile/release and 429 retry) remains disabled when `maxTokensMinute <= 0`.
- `src/agent/deepAgents.js` always registers the context-window middleware in the agent's stack, while keeping the budget enforcement conditional on `maxTokensMinute > 0`.
- Add a regression test verifying a 400 context-window error triggers compaction and re-send when `maxTokensMinute` is `0`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `context-compaction`: The requirement "System detects 400 ContextWindowExceededError and compacts" is updated to state that the reactive compaction handler fires regardless of the `maxTokensMinute` token-budget setting, and that the token-budget throttle remains disabled when `maxTokensMinute` is `0`.

## Impact

- `src/provider/tokenBudgetMiddleware.js` — decouple context-window handling from budget enforcement.
- `src/agent/deepAgents.js` — always register the context-window middleware; keep budget middleware conditional.
- `tests/unit/provider/tokenBudgetMiddleware.test.js` — add regression test for `maxTokensMinute: 0`; update factory tests that assert a `null` return.

## Non-goals

- No change to `config.yaml` defaults.
- No change to the proactive summarization middleware.
- No change to the 429 rate-limit retry behavior.
