# Proposal

## Why

A long-running session eventually fails with a "prompt exceeds the context window" error instead of auto-compacting. The reactive context-window compaction handler (`onContextWindowExceeded`) is bundled inside the token-budget middleware (`src/provider/tokenBudgetMiddleware.js`), which is only registered when `maxTokensMinute > 0`. `createTokenBudgetMiddleware()` returns `null` when `maxTokensMinute` is `0` or unset, and every provider in `config.yaml` sets `rateLimit.maxTokensMinute: 0` by default. Because the middleware is never registered, the compaction-and-re-send safety net is dead code in the default configuration.

## What Changes

- Extract the reactive context-window compaction handler into a dedicated middleware factory `createContextWindowMiddleware({ onContextWindowExceeded })` in a new module `src/provider/contextWindowMiddleware.js`.
- The new middleware detects 400 context-window errors using the existing `isContextWindowError()` regex (moved/exported, regex unchanged), invokes `onContextWindowExceeded(err, request)`, honors a rebuilt request (with `messages` and optional `stateUpdate`), and re-sends once. On success it returns a `Command` carrying `stateUpdate` so the checkpointer agrees with the window actually sent.
- Remove the context-window compaction logic from `createTokenBudgetMiddleware` so the two concerns are fully decoupled (no double-handling when both are present). The token-budget middleware keeps only budget enforcement and 429 rate-limit retry.
- In `src/agent/deepAgents.js`, always register the new context-window middleware in the middleware stack (unconditionally), wiring the existing `compactOnContextWindowExceeded` callback (which calls `compactRequest`). The token-budget middleware remains conditionally registered only when `maxTokensMinute > 0`.
- Preserve middleware ordering so the context-window middleware observes the final post-summarization/post-truncation message set and sits innermost relative to the token-budget middleware, catching the 400 before the token budget sees it.

## Capabilities

### New Capabilities

- `context-window-compaction`: The reactive context-window compaction middleware that detects a 400 context-window error, compacts the request via the existing compaction path, and re-sends once — active regardless of the token-budget `maxTokensMinute` setting.

### Modified Capabilities

- `context-compaction`: The existing "System detects 400 ContextWindowExceededError and compacts" requirement is updated to specify that this detection and re-send is decoupled from the token budget and fires regardless of `maxTokensMinute`.

## Impact

- `src/provider/tokenBudgetMiddleware.js` — remove the 400 context-window path; keep budget enforcement + 429 retry.
- `src/provider/contextWindowMiddleware.js` (new) — the decoupled context-window compaction middleware.
- `src/agent/deepAgents.js` — always register the new middleware; keep token-budget conditional.
- `tests/unit/provider/contextWindowMiddleware.test.js` (new) — migrated 400-compaction tests plus a test proving it fires when `maxTokensMinute` is `0`/unset.
- `tests/unit/provider/tokenBudgetMiddleware.test.js` — remove migrated 400 tests and unused imports.

## Non-goals

- Do NOT change the `isContextWindowError()` regex.
- Do NOT change the compaction path (`agent.compactContext` / `compactRequest` in `src/agent/compaction.js`).
- Do NOT change `config.yaml` provider defaults.
