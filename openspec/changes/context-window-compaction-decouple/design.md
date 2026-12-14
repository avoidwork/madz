# Design

## Context

See proposal.md - Why. The reactive context-window compaction handler (`onContextWindowExceeded`) currently lives inside `createTokenBudgetMiddleware` (`src/provider/tokenBudgetMiddleware.js`), which returns `null` when `maxTokensMinute <= 0`. Since every provider in `config.yaml` sets `rateLimit.maxTokensMinute: 0`, the middleware — and therefore the compaction-and-re-send safety net — is never registered in the default configuration. The compaction path itself (`compactRequest` in `src/agent/compaction.js`) already exists and is wired via `compactOnContextWindowExceeded` in `src/agent/deepAgents.js`.

## Goals / Non-Goals

**Goals:**
- Decouple context-window compaction from token-budget enforcement so it fires regardless of `maxTokensMinute`.
- Preserve the existing compaction path and the `Command`-based state persistence pattern.
- Keep the `isContextWindowError()` regex byte-for-byte unchanged.

**Non-Goals:**
- Changing the `isContextWindowError()` regex.
- Changing the compaction path (`agent.compactContext` / `compactRequest`).
- Changing `config.yaml` provider defaults.

## Decisions

### Decision 1: Extract a dedicated `createContextWindowMiddleware` factory
Create `src/provider/contextWindowMiddleware.js` exporting `createContextWindowMiddleware({ onContextWindowExceeded })`. It owns the 400 context-window detection, the single re-send (`CONTEXT_RETRIES = 1`), the rebuilt-request honoring, and the `Command`-based `stateUpdate` persistence. This mirrors the exact behavior currently in the token-budget middleware's 400 path, so the migration is a faithful extraction rather than a rewrite.

**Alternatives considered:**
- *Keep the handler in the token-budget middleware and always register it.* Rejected: the token-budget middleware's whole purpose is budget enforcement; always registering it would enable budget enforcement even when `maxTokensMinute` is `0`, changing unrelated behavior.
- *Wire compaction into the summarization middleware.* Rejected: the summarization middleware is proactive (triggers at a fraction of the window); the reactive 400 handler is a distinct concern.

### Decision 2: Move `isContextWindowError` into the new module and export it
The regex must be shared and unchanged. Export `isContextWindowError` from `contextWindowMiddleware.js` so it is testable and reusable. The token-budget middleware no longer needs it.

**Alternatives considered:**
- *Duplicate the regex.* Rejected: violates DRY and risks drift.
- *Keep it in tokenBudgetMiddleware and import.* Rejected: the token-budget module should not be a dependency of the context-window module; the new module owns the concern.

### Decision 3: Middleware ordering in `deepAgents.js`
The context-window middleware must be registered so it observes the final post-summarization/post-truncation message set and sits innermost relative to the token-budget middleware, catching the 400 before the token budget sees it. In the current stack, the token-budget middleware is registered before `createContextCalibrationMiddleware` (innermost). The context-window middleware is placed in the same position the token-budget middleware occupied, and the token-budget middleware remains conditionally registered after it.

**Alternatives considered:**
- *Register the context-window middleware after the token budget.* Rejected: the token budget would observe the 400 first and, having no 400 path, would rethrow it; the context-window middleware would then catch it — functionally equivalent, but the ordering is clearer with the context-window middleware innermost.

### Decision 4: Remove the 400 path from the token-budget middleware
`createTokenBudgetMiddleware` keeps only budget enforcement and 429 rate-limit retry. This prevents double-handling when both middlewares are present and keeps each middleware single-responsibility.

## Risks / Trade-offs

- [Double-handling if the 400 path is not fully removed from the token budget] → Remove the 400 block from `createTokenBudgetMiddleware` and verify via tests that the token-budget middleware no longer compacts.
- [Middleware ordering regression] → Place the context-window middleware innermost relative to the token budget and assert ordering in the orchestrator tests.
- [State persistence lost if `stateUpdate` is not returned as a `Command`] → Preserve the existing `Command`-based persistence; covered by the migrated "re-sends the rebuilt request and persists its stateUpdate via a Command" test.

## Migration Plan

No runtime migration needed. The change is a refactor of the middleware wiring; the compaction path and config are unchanged. Rollback is a revert of the branch.

## Open Questions

None.
