# Design: model-retry-fallback-middleware

## Overview

Register three middleware factories from the `langchain` package (`modelRetryMiddleware`, `modelFallbackMiddleware`, `toolRetryMiddleware`) into the madz agent stack, gated by a new `agent.resilience` config section.

## Architecture

### Config Layer

New file `src/config/schemas/resilience.js`:

```js
export const ResilienceSchema = z.object({
  modelRetry: z.object({
    maxRetries: z.number().int().min(0).default(0),
    backoffFactor: z.number().min(1).default(2),
    initialDelayMs: z.number().int().min(0).default(1000),
  }).default({}),
  fallbackModel: z.string().optional(),
  toolRetry: z.object({
    maxRetries: z.number().int().min(0).default(0),
    tools: z.array(z.string()).default([]),
  }).default({}),
});
```

Registered in `AgentSchema` as `resilience: ResilienceSchema.default({})`.

### Middleware Registration

In `src/agent/deepAgents.js`, after the `tokenBudgetMiddleware` creation and before the `createDeepAgent()` call:

1. Read `config.agent.resilience`
2. Build a `resilienceMiddleware` array conditionally:
   - Push `modelRetryMiddleware(...)` when `maxRetries > 0`
   - Push `modelFallbackMiddleware(fallbackModelInstance)` when `fallbackModel` is set
   - Push `toolRetryMiddleware(...)` when `maxRetries > 0 && tools.length > 0`
3. Spread `...resilienceMiddleware` into the middleware array between `tokenBudgetMiddleware` and `createContextCalibrationMiddleware`

### Fallback Model Creation

When `fallbackModel` is configured, create a secondary model instance using the same provider config but with the fallback model name:

```js
const fallbackModel = createInstrumentedChatModel({
  ...providerConfig,
  model: resilience.fallbackModel,
}, { memoryDir });
```

This reuses the provider's base URL, credentials, and rate limits while targeting a different model.

### Middleware Ordering

The `createDeepAgent` middleware array (outermost → innermost):

```
filesystem → codeInterpreter → skills → summarization → copilotRetry → tokenBudget → [resilience] → contextCalibration
```

Within `[resilience]`: `modelRetry → modelFallback → toolRetry`

This ensures:
- Token budget charges once for the whole logical request (including retries)
- Model retry handles transient errors before fallback kicks in
- Tool retry is independent of model-level retry

## Dependencies

- `langchain` package (already a dependency) — exports `modelRetryMiddleware`, `modelFallbackMiddleware`, `toolRetryMiddleware`
- `src/provider/openai.js` — `createInstrumentedChatModel` for fallback model creation
- `src/config/schemas/agent.js` — extended with resilience field

## Trade-offs

- **Using langchain factories vs. custom implementation**: The langchain factories are production-tested, handle abort signals, jitter, and max delay caps. Custom code would duplicate this logic.
- **Defaults are no-op (maxRetries: 0)**: Existing configs work unchanged. Users opt in by setting `maxRetries > 0`.
- **Fallback creates a new model instance**: Slight memory overhead but necessary because `modelFallbackMiddleware` takes model instances, not strings.