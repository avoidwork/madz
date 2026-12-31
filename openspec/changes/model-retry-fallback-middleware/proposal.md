# Proposal

## Why

The madz agent stack currently handles transient errors (429 rate limits, 5xx server errors, network timeouts) only for GitHub Copilot connections via a provider-specific `copilotRetryMiddleware`. All other providers rely on the OpenAI SDK's built-in retry, which does not cover all transient failure modes and provides no model fallback capability. This leaves the agent vulnerable to cascading failures during provider outages or rate-limit storms.

## What Changes

- Add a `resilience` config section under `agent` with `modelRetry`, `fallbackModel`, and `toolRetry` sub-sections
- Register `modelRetryMiddleware` from `langchain` for general-purpose transient error retry with exponential backoff
- Register `modelFallbackMiddleware` from `langchain` (conditionally, when `fallbackModel` is configured) to switch to a secondary model on primary failure
- Register `toolRetryMiddleware` from `langchain` for tool-scoped retry on configured tools
- Add unit tests covering retry behavior, fallback switching, and tool-scoped retries

## Capabilities

### New Capabilities
- `agent-resilience`: Transient error resilience for the agent stack — model retry with exponential backoff, model fallback on failure, and tool-scoped retry

### Modified Capabilities

(none)

## Impact

- **Config**: New `agent.resilience` section in `config.yaml` and `src/config/schemas/resilience.js`
- **Agent**: Modified middleware array in `src/agent/deepAgents.js`
- **Dependencies**: Uses existing `langchain` package exports (no new dependencies)
- **Tests**: New `tests/unit/agent/resilience.test.js`

## Non-goals

- Replacing the existing `copilotRetryMiddleware` (it handles a Copilot-specific 403 pattern)
- Implementing custom retry logic (using langchain's production-tested factories)
- Adding retry to subagent middleware (subagents inherit the orchestrator's model)
- Configuring per-tool retry policies beyond a simple allowlist