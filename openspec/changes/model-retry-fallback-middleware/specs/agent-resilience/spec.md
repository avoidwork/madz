# Spec: agent-resilience

## Purpose

Provide transient error resilience for the madz agent stack through configurable model retry, model fallback, and tool-scoped retry middleware.

## Requirements

### R1: Model Retry

The agent SHALL retry model calls that fail with transient errors (HTTP 429, 5xx, network timeouts) up to a configurable maximum number of retries with exponential backoff.

- **Configuration**: `agent.resilience.modelRetry.maxRetries` (int ≥ 0, default 2), `agent.resilience.modelRetry.backoffFactor` (number ≥ 1, default 2), `agent.resilience.modelRetry.initialDelayMs` (int ≥ 0, default 1000)
- **Behavior**: On a transient error, wait `initialDelayMs * backoffFactor^attempt` milliseconds (capped), then retry. After exhausting retries, propagate the error.
- **Non-transient errors** (4xx other than 429, auth errors) SHALL NOT be retried.

### R2: Model Fallback

When `agent.resilience.fallbackModel` is configured, the agent SHALL switch to the fallback model when the primary model exhausts all retries and still fails.

- **Configuration**: `agent.resilience.fallbackModel` (optional string — model identifier)
- **Behavior**: The fallback middleware catches the error after retry exhaustion and re-invokes with the fallback model instance.
- **Gating**: The fallback middleware is only registered when `fallbackModel` is non-empty.

### R3: Tool Retry

The agent SHALL retry tool calls for configured tools up to a configurable maximum number of retries.

- **Configuration**: `agent.resilience.toolRetry.maxRetries` (int ≥ 0, default 1), `agent.resilience.toolRetry.tools` (string[] — tool names to retry, default [])
- **Behavior**: Only tools listed in `tools` are retried. Other tools pass through without retry.
- **Empty tools list**: When `tools` is empty, no tool retry occurs (no-op).

### R4: Config Schema Validation

The resilience config section SHALL be validated by Zod schema with sensible defaults that make the feature a no-op when unconfigured.

- **Defaults**: `maxRetries: 0` for both model and tool retry (disabled by default), empty tools array, no fallback model
- **Validation**: Negative values rejected, `backoffFactor` must be ≥ 1

### R5: Middleware Ordering

The resilience middleware SHALL be positioned in the agent's middleware array after `tokenBudgetMiddleware` and before `contextCalibrationMiddleware`.

- **Rationale**: The token-budget middleware charges the window once for the whole logical request; the resilience layer retries within that charge. The context-calibration middleware measures the final request as sent.

## Scenarios

### S1: Transient error recovered on retry
- **Given** a model call that fails with HTTP 429 on the first attempt
- **When** `maxRetries` is 2
- **Then** the second attempt succeeds and the agent continues normally

### S2: Transient error exhausts retries
- **Given** a model call that fails with HTTP 500 on all attempts
- **When** `maxRetries` is 2
- **Then** the error propagates after 3 total attempts (1 initial + 2 retries)

### S3: Fallback model activated (delivered via #2890)
- **Given** a primary model that fails with a transient error and exhausts retries
- **When** `fallbackModels` is configured
- **Then** the fallback model is invoked and its response is returned
- **Note**: Covered by `tests/unit/provider/modelFallbackMiddleware.test.js`; not re-tested here.

### S4: Tool retry for configured tool
- **Given** a tool call to "web" that fails transiently
- **When** `toolRetry.tools` includes "web" and `maxRetries` is 1
- **Then** the tool is retried once

### S5: Tool not retried when not configured
- **Given** a tool call to "execute" that fails
- **When** `toolRetry.tools` does not include "execute"
- **Then** the error propagates immediately without retry

### S6: No-op when unconfigured
- **Given** default config (no resilience section)
- **When** the agent starts
- **Then** no resilience middleware is registered and behavior is unchangedbehavior is unchanged