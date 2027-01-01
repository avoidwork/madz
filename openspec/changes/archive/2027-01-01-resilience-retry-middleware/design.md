# Design

## Context

See proposal.md — Why. The madz agent framework uses middleware for cross-cutting concerns (loop detection, call limits). Transient provider errors currently fail the entire run with no recovery path.

## Goals / Non-Goals

**Goals:**
- Provide opt-in retry middleware for model and tool calls
- Classify errors as transient vs non-transient deterministically
- Follow existing middleware registration patterns in `src/agent/deepAgents.js`
- Default to disabled for backward compatibility

**Non-Goals:**
- Circuit breaker or fallback logic
- Automatic retry without operator configuration
- Retry for non-transient errors
- Retry for tools not explicitly listed

## Decisions

### 1. Middleware pattern over wrapper/decorator

**Decision:** Implement as middleware registered in the agent pipeline, matching `loopDetection` and `callLimits`.

**Rationale:** The existing middleware pattern is well-established, testable, and integrates cleanly with the DeepAgents orchestration. A wrapper/decorator would require changes to the provider layer and break separation of concerns.

**Alternative considered:** Provider-level retry (in `src/provider/`). Rejected because it couples retry logic to a specific provider and doesn't compose with tool-level retry.

### 2. Shared error classification utility

**Decision:** Extract transient error detection into a shared utility (`src/agent/middleware/errorClassifier.js`) used by both middleware.

**Rationale:** Avoids duplication, ensures consistent classification, and makes the classification logic independently testable.

### 3. Exponential backoff with configurable factor

**Decision:** `delay = initialDelayMs * (backoffFactor ^ attempt)` with attempt starting at 0.

**Rationale:** Standard exponential backoff. Starting at 0 means the first retry uses `initialDelayMs` directly (no multiplication by factor on first attempt), which is intuitive for operators.

**Alternative considered:** Jitter-based backoff. Deferred to future enhancement to keep initial implementation simple and predictable.

### 4. Tool retry requires explicit tool list

**Decision:** `toolRetry.tools` must be a non-empty array of tool names. Empty array disables middleware.

**Rationale:** Tools may have side effects (file writes, API calls). Requiring explicit opt-in per tool prevents accidental retries of non-idempotent operations.

## Risks / Trade-offs

- **Risk:** Retry storms under sustained failures → Mitigation: maxRetries caps total attempts; exponential backoff spaces them out
- **Risk:** Incorrect error classification retries non-transient errors → Mitigation: Conservative classification (only known transient codes); comprehensive unit tests
- **Risk:** Tool retry on non-idempotent tools causes duplicate side effects → Mitigation: Explicit tool list requirement; operators choose which tools to retry

## Migration Plan

No migration needed. Both middleware default to disabled. Operators opt in by adding `agent.resilience` to their config.yaml. Rollback is simply removing the config section.