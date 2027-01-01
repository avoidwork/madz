# Tasks

## 1. Config Schema

- [ ] 1.1 Create `src/config/schemas/resilience.js` with Zod schema for `agent.resilience.modelRetry` (maxRetries, backoffFactor, initialDelayMs) and `agent.resilience.toolRetry` (maxRetries, tools). Verify by importing the schema and parsing valid/invalid configs in a unit test.
- [ ] 1.2 Integrate resilience schema into the existing agent config schema. Verify by loading config.yaml with and without the resilience section — both must parse successfully.

## 2. Error Classification Utility

- [ ] 2.1 Create `src/agent/middleware/errorClassifier.js` with `isTransientError(error)` function that returns true for 429, 5xx, ECONNRESET, ETIMEDOUT, ENOTFOUND, socket errors. Verify with unit tests covering all transient and non-transient error types.

## 3. Model Retry Middleware

- [ ] 3.1 Create `src/agent/middleware/modelRetry.js` implementing `modelRetryMiddleware` with exponential backoff. Verify with unit tests: retries on transient errors, does not retry non-transient, respects maxRetries, computes correct backoff delays.

## 4. Tool Retry Middleware

- [ ] 4.1 Create `src/agent/middleware/toolRetry.js` implementing `toolRetryMiddleware` that only retries tools in the configured list. Verify with unit tests: retries listed tools on transient errors, skips unlisted tools, does not retry non-transient errors.

## 5. Middleware Registration

- [ ] 5.1 Register `modelRetryMiddleware` in `src/agent/deepAgents.js` when `modelRetry.maxRetries > 0`. Register `toolRetryMiddleware` when `toolRetry.maxRetries > 0` and `tools` is non-empty. Verify with integration test that middleware is conditionally registered.

## 6. Config.yaml Update

- [ ] 6.1 Add `agent.resilience` section to `config.yaml` with commented defaults. Verify by loading the updated config.yaml and confirming defaults are applied.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.