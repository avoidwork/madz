# Proposal

## Why

A runaway agent loop burns tokens and money with no bound. The langchain package (v1.6.11, already a dependency) ships production-grade `modelCallLimitMiddleware` and `toolCallLimitMiddleware` that cap per-run and per-thread model/tool invocations, and deepagents 1.18.0 already forwards their count state keys across the subagent boundary. madz should expose them declaratively instead of writing custom loop-protection code. Closes #2843.

## What Changes

- Add a new `callLimits` config section (`src/config/schemas/callLimits.js`) with `modelRunLimit`, `modelThreadLimit`, `toolRunLimit`, `toolThreadLimit` — all positive integers; thread limits optional.
- Register `callLimits` in `ConfigSchema` (`src/config/config.js`) with `.default({})` so existing configs stay valid; document the section in `config.yaml`.
- Import `modelCallLimitMiddleware` and `toolCallLimitMiddleware` from `langchain` (deepagents 1.18.0 does not export them) and register both in the orchestrator middleware array in `src/agent/deepAgents.js`, after `tokenBudgetMiddleware`.
- Gate `threadLimit` on the checkpointer: thread-level counting requires persisted state, so thread limits are only passed when a checkpointer is present.
- Limits are opt-in: when `callLimits` is unset (default), no limit middleware is registered and behavior is unchanged.

## Capabilities

### New Capabilities
- `call-limits`: Declarative per-run and per-thread caps on model and tool invocations for the orchestrator agent, with checkpointer-gated thread limits and opt-in semantics.

### Modified Capabilities
<!-- None: no existing capability's requirements change. model-loop-detection and
     streaming-loop-detection detect repeated content; this change caps raw
     invocation counts — a distinct behavior. -->

## Impact

- `src/config/schemas/callLimits.js` (new), `src/config/config.js`, `config.yaml`
- `src/agent/deepAgents.js` (import, construction helper, middleware array)
- `tests/unit/agent/callLimits.test.js` (new)
- No new dependencies (`langchain` already present); no breaking changes.

## Non-goals

- Per-tool-name limits (`toolName` option) and exit-behavior configuration.
- Subagent-level or per-agent limit overrides.
- Runtime overrides via LangGraph `configurable`.
- Custom loop-detection logic (covered by existing loop-detection capabilities).