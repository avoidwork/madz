# Design

## Context

See proposal.md — Why. The madz agent stack uses a middleware array in `src/agent/deepAgents.js` to compose cross-cutting concerns (token budget, loop detection, etc.). The `deepagents` package provides `ModelCallLimitMiddleware` and `ToolCallLimitMiddleware` that accept `runLimit` and optional `threadLimit` options. Thread limits require a checkpointer for state persistence across turns.

## Goals / Non-Goals

### Design Goals
- Integrate call-limit middleware using the existing middleware composition pattern
- Ensure graceful degradation when no checkpointer is available
- Maintain backward compatibility — existing configs without `callLimits` must work via defaults

### Design Non-Goals
- Custom middleware implementation (use deepagents built-ins)
- Runtime reconfiguration of limits
- Per-tool or per-model-type granularity beyond the four limit fields

## Decisions

### 1. Use deepagents built-in middleware rather than custom implementation
**Rationale:** The `deepagents` package already exports `ModelCallLimitMiddleware` and `ToolCallLimitMiddleware` with tested counter logic, error handling, and thread-state management. Reimplementing would duplicate effort and introduce maintenance burden.
**Alternative considered:** Custom middleware with our own counter logic — rejected due to unnecessary complexity.

### 2. Position after tokenBudgetMiddleware in the array
**Rationale:** Token budget is a softer, rate-based guardrail. Call limits are a hard stop. Evaluating token budget first means that if the budget is exhausted, the request is paced/delayed before hitting the hard call limit. This ordering provides layered protection.
**Alternative considered:** Before tokenBudgetMiddleware — rejected because a hard call-limit rejection would prevent the softer budget pacing from ever engaging.

### 3. Gate threadLimit on checkpointer presence
**Rationale:** Thread limits require persistent state across turns. Without a checkpointer, there is no mechanism to track cross-turn invocation counts. Passing `threadLimit` without a checkpointer would cause runtime errors or silent failures.
**Alternative considered:** Always pass threadLimit and let the middleware handle the absence — rejected because the deepagents middleware does not gracefully handle missing checkpointer state.

### 4. Config schema uses Zod with optional thread limits
**Rationale:** `modelRunLimit` and `toolRunLimit` are required (every run needs a hard cap). Thread limits are optional because not all deployments use checkpointing. Zod validation ensures type safety and clear error messages.
**Alternative considered:** All four fields optional with defaults — rejected because a missing run limit would silently disable the primary protection.

## Risks / Trade-offs

- **[Risk] deepagents may not export the expected middleware** → Mitigation: Verify package exports before implementation; fall back to custom middleware if needed.
- **[Risk] Default limits too restrictive for legitimate long-running tasks** → Mitigation: Set generous defaults (e.g., 50 model calls, 100 tool calls per run) that can be overridden in config.
- **[Risk] Middleware overhead on every call** → Mitigation: Counter increment and comparison is O(1); negligible compared to network I/O of model/tool calls.

## Migration Plan

1. Add config schema with defaults — existing configs without `callLimits` get defaults automatically
2. Register middleware — no breaking change to existing behavior since defaults are generous
3. No rollback strategy needed — removing the middleware from the array restores previous behavior

## Open Questions

(none)