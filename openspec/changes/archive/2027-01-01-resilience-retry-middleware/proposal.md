# Proposal

## Why

Transient provider errors (429 rate limits, 5xx server errors, connection resets, timeouts) currently fail the entire agent run. Operators have no way to configure automatic retries with backoff, forcing manual intervention or run restarts. This change adds opt-in resilience middleware so transient failures are retried transparently.

## What Changes

- Add `agent.resilience` config section to `config.yaml` with `modelRetry` and `toolRetry` sub-sections
- Create Zod schemas in `src/config/schemas/` for the new resilience config
- Implement `modelRetryMiddleware` that retries model calls on transient errors with exponential backoff
- Implement `toolRetryMiddleware` that retries specific tool calls on transient errors
- Register both middleware in `src/agent/deepAgents.js` following existing patterns (loopDetection, callLimits)
- Both default to disabled (maxRetries=0) — no behaviour change until operator opts in

## Capabilities

### New Capabilities
- `resilience-retry`: Covers model and tool retry middleware with configurable exponential backoff, transient error classification, and opt-in registration

### Modified Capabilities
- `config-system`: Adds `agent.resilience` section to the config schema

## Impact

- **Config**: New `agent.resilience` section in `config.yaml` and corresponding Zod schema
- **Agent orchestration**: New middleware registered in `src/agent/deepAgents.js`
- **New files**: `src/agent/middleware/modelRetry.js`, `src/agent/middleware/toolRetry.js`, `src/config/schemas/resilience.js`
- **Tests**: Unit tests in `tests/unit/agent/middleware/` and `tests/unit/config/schemas/`
- **Dependencies**: None (uses existing Node.js timers and error types)

## Non-goals

- Retry for non-transient errors (4xx except 429, validation, auth)
- Automatic retry without operator configuration
- Retry for tools not explicitly listed in `toolRetry.tools`
- Circuit breaker or fallback logic (future enhancement)