# Design

## Context

`createTokenBudgetMiddleware()` (`src/provider/tokenBudgetMiddleware.js`, lines 89-91) returns `null` when `maxTokensMinute` is `0` or absent. The `onContextWindowExceeded` callback (lines 167-197) that compacts and re-sends on a 400 context-window error lives entirely inside this middleware. In `src/agent/deepAgents.js`, the middleware is spread into the agent's stack only when non-null (line 582). Every provider in `config.yaml` sets `maxTokensMinute: 0`, so the safety net never fires.

The compaction path itself (`compactOnContextWindowExceeded` → `compactRequest`) is functional and wired at lines 603-607. The error detection regex (`isContextWindowError`, lines 236-243) already matches "prompt exceeds the context window". The gap is purely registration.

## Goals / Non-Goals

**Goals:**
- Make context-window compaction fire regardless of the `maxTokensMinute` setting.
- Preserve existing behavior when `maxTokensMinute > 0` (budget enforcement + context-window handling).
- Add regression tests for the default configuration.

**Non-Goals:**
- No changes to the compaction logic or error detection.
- No changes to the token budget enforcement algorithm.
- No config schema changes.

## Decisions

1. **Always return a middleware, conditionally enforce budget.** Rather than creating a separate lightweight middleware for context-window handling (option (a) in the issue), the factory now always returns the full middleware but skips `budget.reserve`/`reconcile`/`release` when `budget` is null. This avoids a second middleware in the stack and keeps the retry loop unified.
2. **Guard all budget operations with `if (budget)`.** Six call sites: `reserve`, `reconcile`, `release`, `estimateCost` (initial and post-compaction), and the `budget.current() > maxTokensMinute` diagnostic. Context-window and 429 logic is untouched.
3. **Remove the conditional spread in deepAgents.js.** Since the factory never returns null, the spread is replaced with a direct reference. The comment is updated to reflect the new contract.

## Risks / Trade-offs

- The middleware is now always in the stack even when no budget is configured. Overhead is negligible: one `budgetEnabled` boolean check per call, no allocation.
- If `onContextWindowExceeded` is not provided (undefined), the context-window error is still thrown — same behavior as before when the middleware was active.