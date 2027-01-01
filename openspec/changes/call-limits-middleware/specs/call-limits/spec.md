# Spec: call-limits

## Purpose

Enforce configurable per-run and per-thread ceilings on model invocations and tool calls to prevent runaway agent behaviour.

## Requirements

### R1: Configuration Schema

The system SHALL accept a `callLimits` configuration section with four optional fields:
- `modelRunLimit` (positive integer): maximum model calls per run
- `modelThreadLimit` (positive integer): maximum model calls per thread
- `toolRunLimit` (positive integer): maximum tool calls per run
- `toolThreadLimit` (positive integer): maximum tool calls per thread

All fields are optional. The section itself is optional and defaults to absent (no limits).

### R2: Validation

The system SHALL reject:
- Zero or negative values
- Non-integer values (floats)
- Non-numeric values (strings, booleans, objects)

### R3: Middleware Registration — Model

When `modelRunLimit` or `modelThreadLimit` is configured, the system SHALL register `modelCallLimitMiddleware` with the corresponding limit(s).

### R4: Middleware Registration — Tool

When `toolRunLimit` or `toolThreadLimit` is configured, the system SHALL register `toolCallLimitMiddleware` with the corresponding limit(s).

### R5: Checkpointer Gate

Thread-level limits (`modelThreadLimit`, `toolThreadLimit`) SHALL only be passed to the middleware when a checkpointer is present. Without a checkpointer, thread state cannot persist across runs, so the limit would be ineffective.

### R6: Backward Compatibility

When `callLimits` is absent or all fields are undefined, the system SHALL NOT register any call-limit middleware. Behaviour SHALL be identical to the current implementation.

### R7: No Empty Registration

The system SHALL NOT call `toolCallLimitMiddleware()` with both `threadLimit` and `runLimit` undefined (the library throws in that case).

## Scenarios

### S1: No configuration (default)
- **Given** `callLimits` is absent or `{}`
- **When** the orchestrator is created
- **Then** no call-limit middleware is registered
- **And** the agent behaves identically to before this change

### S2: Run-level model limit
- **Given** `callLimits.modelRunLimit` is set to 50
- **When** the orchestrator is created
- **Then** `modelCallLimitMiddleware` is registered with `runLimit: 50`
- **And** `threadLimit` is not passed (no checkpointer gate applies to run limits)

### S3: Thread-level model limit with checkpointer
- **Given** `callLimits.modelThreadLimit` is set to 200
- **And** a checkpointer is present
- **When** the orchestrator is created
- **Then** `modelCallLimitMiddleware` is registered with `threadLimit: 200`

### S4: Thread-level model limit without checkpointer
- **Given** `callLimits.modelThreadLimit` is set to 200
- **And** no checkpointer is present
- **When** the orchestrator is created
- **Then** `modelCallLimitMiddleware` is NOT registered (thread limit alone is ineffective without persistence)
- **Or** if `modelRunLimit` is also set, it is registered with only `runLimit`

### S5: Tool limits
- **Given** `callLimits.toolRunLimit` is set to 100
- **When** the orchestrator is created
- **Then** `toolCallLimitMiddleware` is registered with `runLimit: 100`

### S6: Invalid configuration
- **Given** `callLimits.modelRunLimit` is set to -1 or 0 or "abc"
- **When** the config is validated
- **Then** validation fails with a descriptive error