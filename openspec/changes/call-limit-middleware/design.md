# Design

## Context

See proposal.md — Why. The orchestrator is built in `src/agent/deepAgents.js` via `createDeepAgent` with an explicit middleware array (filesystem, code interpreter, skills, summarization, copilot retry, token budget, context calibration). Config sections live in `src/config/schemas/*.js` and are registered on `ConfigSchema` in `src/config/config.js`; the loader is fully schema-driven, so a new section needs no loader logic. Verified against installed packages: `deepagents@1.18.0` does NOT export call-limit middleware factories; `langchain@1.6.11` exports `modelCallLimitMiddleware` and `toolCallLimitMiddleware`. deepagents' subagent state forwarding already lists these middlewares' count channels (`threadModelCallCount`, `runModelCallCount`, `threadToolCallCount`, `runToolCallCount`), so the library is designed to host them.

## Goals / Non-Goals

**Goals:**
- Declarative, validated `callLimits` config section following the one-file-per-section schema convention.
- Opt-in middleware registration with zero behavior change when unconfigured.
- Deterministic thread-limit gating on checkpointer presence.
- A pure, unit-testable construction helper.

**Non-Goals:**
- Per-tool-name limits, exit-behavior configuration, subagent-level overrides, runtime `configurable` overrides.

## Decisions

1. **New schema file `src/config/schemas/callLimits.js`, not an edit to `agent.js`.** The issue text says "Create `src/config/schemas/agent.js`", but that file already exists and holds the `agent` section's `AgentSchema`. The project convention is one schema file per top-level section; a separate `callLimits.js` keeps the section boundary clean. The schema shape matches the issue exactly: `modelRunLimit`/`toolRunLimit` required positive integers, `modelThreadLimit`/`toolThreadLimit` optional positive integers. Alternative considered: nesting under the existing `agent` section — rejected because the issue specifies a top-level `callLimits` section and the loader's env-var reverse mapping keys off top-level section names.

2. **Import from `langchain`, not `deepagents`.** The issue's stated import path is factually wrong for the installed versions (verified: no `CallLimit` exports in deepagents 1.18.0; `langchain` 1.6.11 exports both factories). `langchain` is already a direct dependency used by existing middleware modules (`src/provider/tokenBudgetMiddleware.js` etc.).

3. **Pure helper `buildCallLimitMiddlewares(callLimits, checkpointer)` exported from `src/agent/deepAgents.js`.** Returns an array (empty when no limits configured). This isolates the construction and gating logic for unit tests without booting the orchestrator. Alternative considered: inline construction in `createDeepAgentsOrchestrator` — rejected because it is untestable without a full agent boot.

4. **Opt-in registration.** When `callLimits` is empty, neither middleware is registered. `toolCallLimitMiddleware` throws when both `threadLimit` and `runLimit` are undefined, so the helper only constructs it when at least one limit is present; `modelCallLimitMiddleware` is guarded symmetrically.

5. **Thread-limit gating.** `threadLimit` is passed only when `checkpointer` is truthy. Thread counts persist in checkpointer state; without one, passing `threadLimit` would be misleading. Run limits always apply.

6. **Middleware placement.** Inserted after `tokenBudgetMiddleware` and before the innermost `createContextCalibrationMiddleware`, per the issue. The limit middlewares wrap model calls and tool executions; placement after token budget keeps budget accounting outermost of the limit checks.

## Risks / Trade-offs

- [`toolCallLimitMiddleware` throws on all-undefined limits] → Helper guards construction; only builds when a limit is present.
- [Thread limits silently ignored without a checkpointer] → Documented in the spec and config.yaml comments; run protection still applies.
- [Library defaults may surprise (model: `end`, tool: `continue`)] → Acceptable defaults; exit-behavior config is an explicit non-goal.
- [Config env-var surface grows (`CALL_LIMITS_*`)] → Schema-driven mapping handles it automatically; no loader change.

## Migration Plan

Additive change; no migration. Rollback = revert the commit; default config (`callLimits: {}`) preserves today's behavior exactly.