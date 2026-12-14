# Design

## Context

See proposal.md - Why. The reactive 400 context-window compaction handler (`onContextWindowExceeded`) is bundled inside the token-budget middleware, which `createTokenBudgetMiddleware()` returns `null` for when `maxTokensMinute` is `0`/unset. Because every provider defaults to `maxTokensMinute: 0`, the middleware — and thus the compaction safety net — is never registered.

## Goals / Non-Goals

**Goals**

- Context-window compaction fires regardless of `maxTokensMinute`.
- Token-budget enforcement stays disabled when `maxTokensMinute <= 0`.
- Preserve existing behavior when the budget IS enabled.

**Non-Goals**

- No change to `config.yaml` defaults.
- No change to the proactive summarization middleware.
- No change to 429 rate-limit retry behavior.

## Decisions

**Decision: Keep a single middleware that is always registered, but only enforces the budget when `maxTokensMinute > 0`.**

Rationale: This avoids introducing a second middleware and preserves the existing middleware ordering (innermost = last in the `middleware` array). The `onContextWindowExceeded` callback remains wired to the agent's `compactRequest` path unconditionally.

Alternatives considered:
- (a) Register a separate context-window middleware that is always present. Rejected: adds a second middleware and complicates ordering; the single-middleware approach is simpler and keeps the compaction logic co-located with the error detection.
- (b) Keep `createTokenBudgetMiddleware()` returning `null` and register a separate handler elsewhere. Rejected: the compaction logic is already correctly implemented inside the middleware; only the registration gate is wrong.

**Decision: The middleware's `wrapModelCall` skips budget reservation when `maxTokensMinute <= 0`.**

Rationale: When the budget is disabled, `wrapModelCall` must pass through to `handler(request)` without reserving, reconciling, releasing, or delaying, while still handling 400 context-window errors. This preserves the existing spec requirement "Middleware is a no-op when the budget is disabled" while adding unconditional context-window handling.

## Risks / Trade-offs

- [Existing factory tests assert `createTokenBudgetMiddleware({maxTokensMinute:0})` returns `null`] → These tests must be updated to reflect the new contract (the middleware is always returned; budget enforcement is conditional).
- [Double-registration or ordering drift] → The middleware is registered once in `deepAgents.js`; ordering (innermost = last) is preserved.
- [Budget enforcement accidentally active when disabled] → `wrapModelCall` guards all reserve/reconcile/release calls behind `maxTokensMinute > 0`.

## Migration Plan

No deployment migration required. The change is backward-compatible: when `maxTokensMinute > 0`, behavior is unchanged; when `maxTokensMinute` is `0`, context-window compaction now fires (previously dead code).

## Open Questions

None.
