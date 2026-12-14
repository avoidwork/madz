# Spec Delta

## Purpose

Provides a reactive context-window compaction middleware that detects a 400 context-window error from an LLM provider, compacts the request via the existing compaction path, and re-sends it once — active regardless of the token-budget `maxTokensMinute` setting.

## ADDED Requirements

### Requirement: Context-window compaction middleware is always registered
The system SHALL register a context-window compaction middleware on the deep agent's middleware stack unconditionally, independent of the token-budget `maxTokensMinute` setting. The middleware SHALL detect a 400 context-window error, invoke the compaction callback, and re-send the request once.

#### Scenario: Middleware fires when maxTokensMinute is zero
- **WHEN** `maxTokensMinute` is `0` (or unset) and the LLM returns a 400 context-window error
- **THEN** the system compacts the context and re-sends the request once

#### Scenario: Middleware fires when maxTokensMinute is unset
- **WHEN** `maxTokensMinute` is absent and the LLM returns a 400 context-window error
- **THEN** the system compacts the context and re-sends the request once

### Requirement: Context-window compaction is decoupled from token-budget enforcement
The context-window compaction behavior SHALL be implemented in a dedicated middleware separate from the token-budget middleware. The token-budget middleware SHALL NOT contain context-window compaction handling, so the two concerns do not double-handle a 400 context-window error when both middlewares are present.

#### Scenario: Token-budget middleware does not compact
- **WHEN** the token-budget middleware wraps a model call that returns a 400 context-window error
- **THEN** the token-budget middleware does not itself invoke compaction

### Requirement: Context-window compaction re-sends a rebuilt request and persists state
When a 400 context-window error is detected, the system SHALL invoke the compaction callback with the error and the request, honor a rebuilt request (with `messages` and optional `stateUpdate`), and re-send the request once. On success the system SHALL persist the `stateUpdate` via a `Command` so the checkpointer agrees with the window actually sent.

#### Scenario: Rebuilt request is re-sent
- **WHEN** the compaction callback returns a rebuilt request with compacted `messages`
- **THEN** the system re-sends the request with the compacted messages

#### Scenario: stateUpdate is persisted via a Command
- **WHEN** the re-sent request succeeds and the rebuilt request carried a `stateUpdate`
- **THEN** the system returns a `Command` carrying the `stateUpdate`

#### Scenario: Retry after compaction still fails with a context-window error
- **WHEN** the re-sent request also fails with a 400 context-window error
- **THEN** the system surfaces the error to the user

### Requirement: Non-context 400 errors are not compacted
The system SHALL NOT compact on a 400 error that does not match the context-window pattern (e.g. an invalid API key), and SHALL propagate such errors normally.

#### Scenario: Non-context 400 error is not compacted
- **WHEN** the LLM returns a 400 error with message "Invalid API key"
- **THEN** the system does NOT compact and propagates the error normally
