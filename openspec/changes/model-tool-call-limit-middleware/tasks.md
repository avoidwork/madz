# Tasks

## 1. Configuration Schema

- [ ] 1.1 Add `callLimits` object to the agent config schema in `src/config/schemas/agent.js` with fields `modelRunLimit` (number, required), `modelThreadLimit` (number, optional), `toolRunLimit` (number, required), `toolThreadLimit` (number, optional). Verify by running existing config validation tests.
- [ ] 1.2 Add default `callLimits` values in `config.yaml` under `agent.callLimits`. Verify by loading config and confirming defaults are applied when no explicit `callLimits` is set.

## 2. Middleware Registration

- [ ] 2.1 Import `ModelCallLimitMiddleware` and `ToolCallLimitMiddleware` from `deepagents` in `src/agent/deepAgents.js`. Verify the imports resolve without error.
- [ ] 2.2 Register both middleware in the middleware array after `tokenBudgetMiddleware`, passing `runLimit` from config and conditionally passing `threadLimit` only when a checkpointer is present. Verify middleware array ordering in unit test.
- [ ] 2.3 Gate `threadLimit` options on checkpointer presence — when no checkpointer is configured, only pass `runLimit`. Verify with unit test covering both checkpointer-present and checkpointer-absent cases.

## 3. Testing

- [ ] 3.1 Write unit tests for config schema validation (valid config accepted, missing required fields rejected, defaults applied). Verify all tests pass.
- [ ] 3.2 Write unit tests for middleware registration and checkpointer gating behavior. Verify all tests pass.

## Workflow follow-up

- Archive the change after implementation is verified.
- Verify the archived result.