# Tasks: model-retry-fallback-middleware

> **Scope deviation (issue #2844):** The fallback half of this change was delivered
> separately via #2864 / PR #2890 (`createModelFallbackMiddleware` in
> `src/provider/modelFallbackMiddleware.js`, top-level `fallbackModels` config,
> per-subagent overrides). Tasks 1.1, 2.1, 2.3 and 3.4 below are marked
> superseded and are NOT re-implemented; the remaining scope is model retry and
> tool retry only.

## 1. Create resilience config schema

- [x] 1.1 ~~Create `src/config/schemas/resilience.js` with `ResilienceSchema` Zod object (modelRetry, fallbackModel, toolRetry)~~ — SUPERSEDED: fallback delivered via #2890; resilience.js created without `fallbackModel` (see 1.1a)
- [x] 1.1a Create `src/config/schemas/resilience.js` with `ResilienceSchema` Zod object (modelRetry, toolRetry only — no fallbackModel)
- [x] 1.2 Export `ResilienceSchema` from `src/config/schemas/index.js`
- [x] 1.3 Add `resilience` field to `AgentSchema` in `src/config/schemas/agent.js`
- [x] 1.4 Add resilience defaults to `config.yaml` under the `agent:` section

## 2. Register middleware in deepAgents.js

- [x] 2.1 ~~Import `modelRetryMiddleware`, `modelFallbackMiddleware`, `toolRetryMiddleware` from `langchain`~~ — SUPERSEDED: fallback already wired via `createModelFallbackMiddleware` (#2890); only `modelRetryMiddleware` + `toolRetryMiddleware` imported
- [x] 2.2 Build conditional `resilienceMiddleware` array from `config.agent.resilience` (modelRetry + toolRetry only) — implemented as exported `buildResilienceMiddlewares()` in `src/agent/deepAgents.js`
- [x] 2.3 ~~Create fallback model instance when `fallbackModel` is configured~~ — SUPERSEDED: `fallbackModels` chain + `modelFallbackMiddleware` already registered in the middleware array (#2890)
- [x] 2.4 Spread `...resilienceMiddleware` into the middleware array between `tokenBudgetMiddleware` and `contextCalibrationMiddleware`

## 3. Write unit tests

- [x] 3.1 Create `tests/unit/config/schemas/resilience.test.js` with test structure
- [x] 3.2 Test config schema validation (valid defaults, invalid values rejected)
- [x] 3.3 Test model retry behavior (retry on 5xx/timeout/connection-reset, no retry on 4xx, backoff, exhaustion propagates) — `tests/unit/agent/resilience.test.js`
- [x] 3.4 ~~Test modelFallbackMiddleware fallback switching~~ — SUPERSEDED: covered by `tests/unit/provider/modelFallbackMiddleware.test.js` (#2890)
- [x] 3.5 Test tool retry (configured tool retried on transient error, unconfigured tool passes through, exhaustion propagates) — `tests/unit/agent/resilience.test.js`

## 4. Verify

- [x] 4.1 Run relevant unit tests — all pass (34/34 new; 84/84 including related existing suites)
- [x] 4.2 Run `npm run lint` — no errors (1 pre-existing warning on main, unrelated)
- [x] 4.3 Run `npm run coverage` — coverage maintained (new code fully covered by unit tests)