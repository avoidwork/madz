# Spec Delta

## Purpose

Provides per-run and per-thread invocation limits for model calls and tool calls, preventing runaway agent loops from exhausting API budgets regardless of per-call token cost.

## ADDED Requirements

### Requirement: Model call run limit enforced per invocation
The system SHALL enforce a maximum number of model invocations per single run via `ModelCallLimitMiddleware`. When the configured `modelRunLimit` is reached, the middleware SHALL reject further model calls for that run.

#### Scenario: Model calls within limit
- **WHEN** a run has made fewer model calls than `modelRunLimit`
- **THEN** the middleware SHALL pass through to the model handler without restriction

#### Scenario: Model call limit exceeded
- **WHEN** a run has already made `modelRunLimit` model calls
- **THEN** the middleware SHALL reject the next model call and surface an error indicating the limit was exceeded

### Requirement: Model call thread limit enforced across turns
The system SHALL enforce a maximum number of model invocations per thread via `ModelCallLimitMiddleware` when a checkpointer is present. When the configured `modelThreadLimit` is reached, the middleware SHALL reject further model calls for that thread.

#### Scenario: Thread limit enforced with checkpointer
- **WHEN** a thread has made `modelThreadLimit` model calls across multiple turns and a checkpointer is configured
- **THEN** the middleware SHALL reject the next model call for that thread

#### Scenario: Thread limit not passed without checkpointer
- **WHEN** no checkpointer is configured
- **THEN** the middleware SHALL NOT receive a `threadLimit` option and SHALL only enforce `runLimit`

### Requirement: Tool call run limit enforced per invocation
The system SHALL enforce a maximum number of tool invocations per single run via `ToolCallLimitMiddleware`. When the configured `toolRunLimit` is reached, the middleware SHALL reject further tool calls for that run.

#### Scenario: Tool calls within limit
- **WHEN** a run has made fewer tool calls than `toolRunLimit`
- **THEN** the middleware SHALL pass through to the tool handler without restriction

#### Scenario: Tool call limit exceeded
- **WHEN** a run has already made `toolRunLimit` tool calls
- **THEN** the middleware SHALL reject the next tool call and surface an error indicating the limit was exceeded

### Requirement: Tool call thread limit enforced across turns
The system SHALL enforce a maximum number of tool invocations per thread via `ToolCallLimitMiddleware` when a checkpointer is present. When the configured `toolThreadLimit` is reached, the middleware SHALL reject further tool calls for that thread.

#### Scenario: Tool thread limit enforced with checkpointer
- **WHEN** a thread has made `toolThreadLimit` tool calls across multiple turns and a checkpointer is configured
- **THEN** the middleware SHALL reject the next tool call for that thread

#### Scenario: Tool thread limit not passed without checkpointer
- **WHEN** no checkpointer is configured
- **THEN** the middleware SHALL NOT receive a `threadLimit` option and SHALL only enforce `runLimit`

### Requirement: Call limits configured via agent config schema
The system SHALL expose a `callLimits` configuration object in the agent config schema with fields `modelRunLimit` (number, required), `modelThreadLimit` (number, optional), `toolRunLimit` (number, required), and `toolThreadLimit` (number, optional).

#### Scenario: Valid configuration accepted
- **WHEN** the agent config includes a `callLimits` object with `modelRunLimit` and `toolRunLimit` set to positive integers
- **THEN** the config loader SHALL accept the configuration without error

#### Scenario: Missing required fields rejected
- **WHEN** the agent config includes a `callLimits` object missing `modelRunLimit` or `toolRunLimit`
- **THEN** the config loader SHALL reject the configuration with a validation error

### Requirement: Default call limits applied when unconfigured
The system SHALL apply default values for `callLimits` from `config.yaml` when no explicit configuration is provided.

#### Scenario: Defaults applied on startup
- **WHEN** the agent config does not include a `callLimits` section
- **THEN** the system SHALL use the default values from `config.yaml` for all limit fields

### Requirement: Middleware registered after token budget middleware
The `ModelCallLimitMiddleware` and `ToolCallLimitMiddleware` SHALL be registered in the middleware array after `tokenBudgetMiddleware` to ensure token budget is evaluated before call limits.

#### Scenario: Middleware ordering
- **WHEN** the agent middleware array is constructed
- **THEN** `ModelCallLimitMiddleware` and `ToolCallLimitMiddleware` SHALL appear after `tokenBudgetMiddleware` in the array