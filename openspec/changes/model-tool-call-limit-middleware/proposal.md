# Proposal

## Why

The madz agent stack has token-budget middleware and loop-detection middleware, but no hard cap on the total number of model invocations or tool invocations per run or per thread. A runaway agent loop can exhaust API budgets and credits even when individual calls are small. Adding explicit call-limit middleware provides a second, independent guardrail that bounds total invocations regardless of token cost per call.

## What Changes

- Add a `callLimits` configuration object to the agent config schema (`src/config/schemas/agent.js`) with `modelRunLimit`, `modelThreadLimit`, `toolRunLimit`, and `toolThreadLimit` fields
- Add default values for `callLimits` in `config.yaml`
- Import and register `ModelCallLimitMiddleware` and `ToolCallLimitMiddleware` from the `deepagents` package in `src/agent/deepAgents.js`, positioned after `tokenBudgetMiddleware` in the middleware array
- Gate `threadLimit` options on checkpointer presence — only pass thread limits when a checkpointer is configured
- Wire the config loader to pass `callLimits` values to the middleware constructors

## Non-goals

- Changes to the checkpointer implementation itself
- Changes to the deepagents library internals
- UI/dashboard for monitoring call limits in real time
- Dynamic runtime adjustment of limits without restart
- Modifying the existing token-budget or loop-detection middleware

## Capabilities

### New Capabilities
- `call-limit-middleware`: Per-run and per-thread model/tool invocation limits that prevent runaway loops by capping total invocations independent of token cost

### Modified Capabilities

(none)

## Impact

- **Code:** `src/agent/deepAgents.js` (middleware array), `src/config/schemas/agent.js` (schema), `config.yaml` (defaults), config loader
- **Dependencies:** Relies on `deepagents` package exporting `ModelCallLimitMiddleware` and `ToolCallLimitMiddleware`
- **APIs:** No external API changes — internal middleware registration only
- **Systems:** Checkpointer presence detection (`src/session/checkpointer.js`)