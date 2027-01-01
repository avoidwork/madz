# Tasks: call-limits-middleware

## 1. Create CallLimitsSchema

- [ ] Create `src/config/schemas/callLimits.js` with `CallLimitsSchema` (strict Zod object, four optional positive-integer fields, `.default({})`)
- [ ] Add JSDoc comment explaining the schema

## 2. Wire Schema into Config System

- [ ] Export `CallLimitsSchema` from `src/config/schemas/index.js`
- [ ] Import `CallLimitsSchema` in `src/config/config.js`
- [ ] Add `callLimits: CallLimitsSchema.default({})` to `ConfigSchema`
- [ ] Re-export `CallLimitsSchema` from `config.js` for backward compatibility
- [ ] Add `callLimits: {}` to `config.yaml`

## 3. Add `langchain` as Explicit Dependency

- [ ] Add `"langchain": "^1.6.4"` to `package.json` dependencies

## 4. Register Middleware in Orchestrator

- [ ] Import `modelCallLimitMiddleware` and `toolCallLimitMiddleware` from `langchain` in `src/agent/deepAgents.js`
- [ ] Compute model call limit options (runLimit always, threadLimit only with checkpointer)
- [ ] Compute tool call limit options (runLimit always, threadLimit only with checkpointer)
- [ ] Conditionally register middleware in the `middleware: [...]` array (after summarization, before copilotRetry/tokenBudget)
- [ ] Guard against empty registration (no middleware when no limits configured)

## 5. Unit Tests — Schema

- [ ] Create `tests/unit/config/schemas/callLimits.test.js`
- [ ] Test: defaults to `{}` when empty
- [ ] Test: accepts valid positive integers
- [ ] Test: rejects zero, negative, float, string values
- [ ] Test: rejects unknown keys (strict)

## 6. Unit Tests — Middleware Registration

- [ ] Create `tests/unit/agent/callLimitsMiddleware.test.js`
- [ ] Test: no middleware registered when callLimits is empty
- [ ] Test: modelCallLimitMiddleware registered when modelRunLimit set
- [ ] Test: toolCallLimitMiddleware registered when toolRunLimit set
- [ ] Test: threadLimit passed when checkpointer present
- [ ] Test: threadLimit NOT passed when no checkpointer
- [ ] Test: both middleware registered when all limits set