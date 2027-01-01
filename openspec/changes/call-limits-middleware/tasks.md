# Tasks: call-limits-middleware

## 1. Create CallLimitsSchema

- [x] Create `src/config/schemas/callLimits.js` with `CallLimitsSchema` (strict Zod object, four optional positive-integer fields, `.default({})`)
- [x] Add JSDoc comment explaining the schema

## 2. Wire Schema into Config System

- [x] Export `CallLimitsSchema` from `src/config/schemas/index.js`
- [x] Import `CallLimitsSchema` in `src/config/config.js`
- [x] Add `callLimits: CallLimitsSchema.default({})` to `ConfigSchema`
- [x] Re-export `CallLimitsSchema` from `config.js` for backward compatibility
- [x] Add `callLimits: {}` to `config.yaml`

## 3. Add `langchain` as Explicit Dependency

- [x] Add `"langchain": "^1.6.4"` to `package.json` dependencies

## 4. Register Middleware in Orchestrator

- [x] Import `modelCallLimitMiddleware` and `toolCallLimitMiddleware` from `langchain` in `src/agent/deepAgents.js`
- [x] Compute model call limit options (runLimit always, threadLimit only with checkpointer)
- [x] Compute tool call limit options (runLimit always, threadLimit only with checkpointer)
- [x] Conditionally register middleware in the `middleware: [...]` array (after summarization, before copilotRetry/tokenBudget)
- [x] Guard against empty registration (no middleware when no limits configured)

## 5. Unit Tests — Schema

- [x] Create `tests/unit/config/schemas/callLimits.test.js`
- [x] Test: defaults to `{}` when empty
- [x] Test: accepts valid positive integers
- [x] Test: rejects zero, negative, float, string values
- [x] Test: rejects unknown keys (strict)

## 6. Unit Tests — Middleware Registration

- [x] Create `tests/unit/agent/callLimitsMiddleware.test.js`
- [x] Test: no middleware registered when callLimits is empty
- [x] Test: modelCallLimitMiddleware registered when modelRunLimit set
- [x] Test: toolCallLimitMiddleware registered when toolRunLimit set
- [x] Test: threadLimit passed when checkpointer present
- [x] Test: threadLimit NOT passed when no checkpointer
- [x] Test: both middleware registered when all limits set