# Spec Delta: agent-resilience

## Purpose

Provide transient error resilience for the madz agent stack through configurable model retry and tool-scoped retry middleware. Model fallback is delivered separately via the top-level `fallbackModels` config and `createModelFallbackMiddleware` (#2864 / PR #2890) and is not part of this capability's delta.

## ADDED Requirements

### Requirement: Model Retry

The agent SHALL retry model calls that fail with transient errors (HTTP 429, 5xx, network timeouts, connection resets) up to a configurable maximum number of retries with exponential backoff.

The system SHALL validate the configuration via `agent.resilience.modelRetry`: `maxRetries` (int ≥ 0, default 0 — disabled), `backoffFactor` (number ≥ 1, default 2), `initialDelayMs` (int ≥ 0, default 1000). On a transient error the system SHALL wait `initialDelayMs * backoffFactor^attempt` milliseconds (capped), then retry. After exhausting retries the error SHALL propagate so downstream resilience layers (e.g. model fallback) can act. Non-transient errors (4xx other than 429, auth errors, aborts) SHALL NOT be retried. The retry predicate SHALL be the same transient-error predicate used by the fallback middleware (`shouldFallback`).

#### Scenario: Transient error recovered on retry

- **GIVEN** a model call that fails with HTTP 429 on the first attempt
- **WHEN** `maxRetries` is 2
- **THEN** the second attempt succeeds and the agent continues normally

#### Scenario: Transient error exhausts retries

- **GIVEN** a model call that fails with HTTP 500 on all attempts
- **WHEN** `maxRetries` is 2
- **THEN** the error propagates after 3 total attempts (1 initial + 2 retries)

#### Scenario: Client errors are not retried

- **GIVEN** a model call that fails with HTTP 400, 401, 403, or 404
- **WHEN** `maxRetries` is greater than 0
- **THEN** the error propagates immediately without retry

### Requirement: Tool Retry

The agent SHALL retry tool calls for configured tools up to a configurable maximum number of retries on transient errors.

The system SHALL validate the configuration via `agent.resilience.toolRetry`: `maxRetries` (int ≥ 0, default 0 — disabled), `tools` (string[] of tool names, default []). Only tools listed in `tools` SHALL be retried; other tools SHALL pass through without retry. When `tools` is empty the middleware SHALL NOT be registered (an empty allowlist must not retry all tools).

#### Scenario: Tool retry for configured tool

- **GIVEN** a tool call to "web.search" that fails with a transient error
- **WHEN** `toolRetry.tools` includes "web.search" and `maxRetries` is 1
- **THEN** the tool is retried once

#### Scenario: Tool not retried when not configured

- **GIVEN** a tool call to "execute" that fails
- **WHEN** `toolRetry.tools` does not include "execute"
- **THEN** the error propagates immediately without retry

### Requirement: Resilience Config Schema Validation

The resilience config section SHALL be validated by a Zod schema (`src/config/schemas/resilience.js`) with defaults that make the feature a no-op when unconfigured.

Defaults SHALL disable both retry layers (`maxRetries: 0`), leave the tool allowlist empty, and carry no fallback model field (fallback lives in the top-level `fallbackModels` section, #2890). Negative values SHALL be rejected and `backoffFactor` SHALL be ≥ 1.

#### Scenario: No-op when unconfigured

- **GIVEN** default config (no resilience section)
- **WHEN** the agent starts
- **THEN** no resilience middleware is registered and behavior is unchanged

#### Scenario: Invalid values rejected

- **GIVEN** a config with a negative `maxRetries` or a `backoffFactor` below 1
- **WHEN** the config is validated
- **THEN** validation rejects the entry

### Requirement: Middleware Ordering

The resilience middleware SHALL be positioned in the agent's middleware array after `tokenBudgetMiddleware` and before `contextCalibrationMiddleware`.

The token-budget middleware charges the window once for the whole logical request; the resilience layer retries within that charge. The context-calibration middleware measures the final request as sent.

#### Scenario: Retries happen within a single window charge

- **GIVEN** a model call that is retried after a transient error
- **WHEN** the token-budget middleware accounts for the request
- **THEN** the window is charged once for the whole logical request including retries