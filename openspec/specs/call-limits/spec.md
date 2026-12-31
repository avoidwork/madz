# call-limits Specification

## Purpose

Declarative per-run and per-thread caps on model and tool invocations for the orchestrator agent, preventing runaway loops through configuration rather than custom code.

## Requirements

### Requirement: Call limits configuration section

The system SHALL accept an optional `callLimits` configuration section with the fields `modelRunLimit`, `modelThreadLimit`, `toolRunLimit`, and `toolThreadLimit`. Each field MUST be a positive integer; `modelThreadLimit` and `toolThreadLimit` are optional, while `modelRunLimit` and `toolRunLimit` are required when the section is present. The section SHALL default to empty (no limits configured).

#### Scenario: Valid configuration parses

- **WHEN** the config contains `callLimits: { modelRunLimit: 50, toolRunLimit: 100 }`
- **THEN** config validation succeeds and the resolved config exposes both limits

#### Scenario: Invalid values are rejected

- **WHEN** the config contains a non-positive or non-integer limit (e.g. `modelRunLimit: 0` or `modelRunLimit: 1.5`)
- **THEN** config validation fails with a schema error

#### Scenario: Section absent by default

- **WHEN** no `callLimits` section is configured
- **THEN** the resolved config exposes an empty `callLimits` object and no limit enforcement is active

### Requirement: Runaway protection via call limit middleware

When `callLimits` is configured, the orchestrator SHALL enforce the configured limits on model invocations and tool invocations using the langchain call-limit middlewares, registered after the token-budget middleware in the orchestrator middleware stack.

#### Scenario: Model run limit enforced

- **WHEN** `modelRunLimit` is configured and a single run reaches the limit
- **THEN** the agent stops making further model calls for that run

#### Scenario: Tool run limit enforced

- **WHEN** `toolRunLimit` is configured and a single run reaches the limit
- **THEN** further tool invocations are blocked or the run ends, per the middleware's exit behavior

#### Scenario: No limits configured means no middleware

- **WHEN** `callLimits` is empty or unset
- **THEN** no call-limit middleware is registered and agent behavior is unchanged

### Requirement: Thread limits gated on checkpointer

The system SHALL only apply `modelThreadLimit` and `toolThreadLimit` when a checkpointer is present, because thread-level counting requires state persisted across runs. Run limits SHALL apply regardless of checkpointer presence.

#### Scenario: Thread limit applied with checkpointer

- **WHEN** a checkpointer is configured and `modelThreadLimit`/`toolThreadLimit` are set
- **THEN** the thread limits are passed to the call-limit middlewares

#### Scenario: Thread limits ignored without checkpointer

- **WHEN** no checkpointer is configured and thread limits are set
- **THEN** the thread limits are NOT passed to the middlewares, while the run limits remain enforced
