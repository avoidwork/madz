# Tasks: model-retry-fallback-middleware

## 1. Create resilience config schema

- [ ] 1.1 Create `src/config/schemas/resilience.js` with `ResilienceSchema` Zod object (modelRetry, fallbackModel, toolRetry)
- [ ] 1.2 Export `ResilienceSchema` from `src/config/schemas/index.js`
- [ ] 1.3 Add `resilience` field to `AgentSchema` in `src/config/schemas/agent.js`
- [ ] 1.4 Add resilience defaults to `config.yaml` under the `agent:` section

## 2. Register middleware in deepAgents.js

- [ ] 2.1 Import `modelRetryMiddleware`, `modelFallbackMiddleware`, `toolRetryMiddleware` from `langchain`
- [ ] 2.2 Build conditional `resilienceMiddleware` array from `config.agent.resilience`
- [ ] 2.3 Create fallback model instance when `fallbackModel` is configured
- [ ] 2.4 Spread `...resilienceMiddleware` into the middleware array between `tokenBudgetMiddleware` and `contextCalibrationMiddleware`

## 3. Write unit tests

- [ ] 3.1 Create `tests/unit/agent/resilience.test.js` with test structure
- [ ] 3.2 Test config schema validation (valid defaults, invalid values rejected)
- [ ] 3.3 Test modelRetryMiddleware retry behavior (success after retry, exhaustion)
- [ ] 3.4 Test modelFallbackMiddleware fallback switching
- [ ] 3.5 Test toolRetryMiddleware tool-scoped retry

## 4. Verify

- [ ] 4.1 Run `npm run test` — all tests pass
- [ ] 4.2 Run `npm run lint` — no errors
- [ ] 4.3 Run `npm run coverage` — coverage maintained