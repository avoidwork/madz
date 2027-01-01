# call-limits Specification

## Purpose

Enforce configurable per-run and per-thread ceilings on model invocations and tool calls to prevent runaway agent behaviour.

## Requirements

### Requirement: Call Limits Configuration Schema

The system SHALL accept a `callLimits` configuration section with four optional fields: `modelRunLimit`, `modelThreadLimit`, `toolRunLimit`, `toolThreadLimit`. All fields are optional positive integers. The section itself is optional and defaults to absent (no limits).

#### Scenario: No configuration (default)

- **Given** `callLimits` is absent or `{}`
- **When** the orchestrator is created
- **Then** no call-limit middleware is registered
- **And** the agent behaves identically to before this change

#### Scenario: Invalid configuration rejected

- **Given** `callLimits.modelRunLimit` is set to -1 or 0 or "abc"
- **When** the config is validated
- **Then** validation fails with a descriptive error

### Requirement: Model Call Limit Middleware Registration

When `modelRunLimit` or `modelThreadLimit` is configured, the system SHALL register `modelCallLimitMiddleware` with the corresponding limit(s). Thread-level limits are only passed when a checkpointer is present.

#### Scenario: Run-level model limit

- **Given** `callLimits.modelRunLimit` is set to 50
- **When** the orchestrator is created
- **Then** `modelCallLimitMiddleware` is registered with `runLimit: 50`

#### Scenario: Thread-level model limit with checkpointer

- **Given** `callLimits.modelThreadLimit` is set to 200
- **And** a checkpointer is present
- **When** the orchestrator is created
- **Then** `modelCallLimitMiddleware` is registered with `threadLimit: 200`

#### Scenario: Thread-level model limit without checkpointer

- **Given** `callLimits.modelThreadLimit` is set to 200
- **And** no checkpointer is present
- **When** the orchestrator is created
- **Then** `threadLimit` is NOT passed to the middleware

### Requirement: Tool Call Limit Middleware Registration

When `toolRunLimit` or `toolThreadLimit` is configured, the system SHALL register `toolCallLimitMiddleware` with the corresponding limit(s). Thread-level limits are only passed when a checkpointer is present.

#### Scenario: Tool run limit

- **Given** `callLimits.toolRunLimit` is set to 100
- **When** the orchestrator is created
- **Then** `toolCallLimitMiddleware` is registered with `runLimit: 100`

#### Scenario: No empty registration

- **Given** no tool limits are configured
- **When** the orchestrator is created
- **Then** `toolCallLimitMiddleware` is NOT called (avoids library throw on empty options)
