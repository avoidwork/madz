# resilience-retry Specification

## Purpose

Provides opt-in resilience middleware that retries model and tool calls on transient provider errors with configurable exponential backoff, preventing entire agent runs from failing on recoverable conditions.

## Requirements

### Requirement: Model retry middleware retries transient errors

The system SHALL retry model calls when a transient error occurs (HTTP 429, 5xx, ECONNRESET, ETIMEDOUT, ENOTFOUND, socket errors) up to the configured maximum number of retries with exponential backoff.

#### Scenario: Model call fails with 429 and retries succeed
- **WHEN** a model call returns HTTP 429 and maxRetries is greater than 0
- **THEN** the system retries the call after the computed backoff delay
- **AND** the retry succeeds without failing the run

#### Scenario: Model call fails with 5xx and exhausts retries
- **WHEN** a model call returns HTTP 503 and maxRetries is 2
- **THEN** the system retries exactly 2 times with increasing delays
- **AND** after exhausting retries the error propagates

#### Scenario: Model call fails with non-transient error
- **WHEN** a model call returns HTTP 401 (authentication failure)
- **THEN** the system does NOT retry
- **AND** the error propagates immediately

### Requirement: Model retry uses exponential backoff

The system SHALL compute retry delays as `initialDelayMs * (backoffFactor ^ attemptNumber)` where attemptNumber starts at 0.

#### Scenario: Backoff delays increase exponentially
- **WHEN** initialDelayMs is 1000 and backoffFactor is 2
- **THEN** the first retry waits 1000ms, second retry waits 2000ms, third waits 4000ms

### Requirement: Tool retry middleware retries transient errors for listed tools

The system SHALL retry tool calls when a transient error occurs and the tool name is in the configured `tools` array, up to the configured maximum number of retries.

#### Scenario: Listed tool fails with connection reset and retries succeed
- **WHEN** a tool named "web-search" fails with ECONNRESET and "web-search" is in the tools array
- **THEN** the system retries the tool call
- **AND** the retry succeeds without failing the run

#### Scenario: Unlisted tool fails with transient error
- **WHEN** a tool named "file-read" fails with ECONNRESET and "file-read" is NOT in the tools array
- **THEN** the system does NOT retry
- **AND** the error propagates immediately

#### Scenario: Listed tool fails with non-transient error
- **WHEN** a tool named "web-search" fails with HTTP 400 (bad request) and "web-search" is in the tools array
- **THEN** the system does NOT retry
- **AND** the error propagates immediately

### Requirement: Transient error classification

The system SHALL classify the following as transient (retryable): HTTP 429, HTTP 5xx (500-599), ECONNRESET, ETIMEDOUT, ENOTFOUND, and socket-level errors. All other errors SHALL be classified as non-transient (not retryable).

#### Scenario: 429 is classified as transient
- **WHEN** an error has status code 429
- **THEN** the error is classified as transient

#### Scenario: 400 is classified as non-transient
- **WHEN** an error has status code 400
- **THEN** the error is classified as non-transient

#### Scenario: ECONNRESET is classified as transient
- **WHEN** an error has code ECONNRESET
- **THEN** the error is classified as transient

### Requirement: Middleware registration is conditional

The system SHALL register modelRetryMiddleware only when `modelRetry.maxRetries > 0`. The system SHALL register toolRetryMiddleware only when `toolRetry.maxRetries > 0` AND `toolRetry.tools` is non-empty.

#### Scenario: Model retry disabled by default
- **WHEN** config has no resilience section or modelRetry.maxRetries is 0
- **THEN** modelRetryMiddleware is NOT registered

#### Scenario: Tool retry disabled when tools array is empty
- **WHEN** toolRetry.maxRetries is 3 but tools is an empty array
- **THEN** toolRetryMiddleware is NOT registered

#### Scenario: Both middleware registered when configured
- **WHEN** modelRetry.maxRetries is 3 and toolRetry.maxRetries is 2 and tools is ["web-search"]
- **THEN** both modelRetryMiddleware and toolRetryMiddleware are registered
