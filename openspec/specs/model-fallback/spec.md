# model-fallback Specification

## Purpose

Provider-outage resilience for the agent stack: when the primary LLM model
fails with a provider-side error after retries are exhausted, the system
transparently continues on the next model in a configured fallback chain,
with telemetry and structured logging on activation.

## Requirements

### Requirement: Ordered fallback chain configuration

The system SHALL accept a `fallbackModels` configuration section containing an
ordered list of `provider:model` strings, validated at config-load time. Each
entry MUST have a non-empty provider segment and a non-empty model segment
separated by the first colon. An absent or empty list disables fallback.

#### Scenario: Valid chain loads

- **WHEN** config contains `fallbackModels: ["azure:gpt-4o", "openai:gpt-4o-mini"]`
- **THEN** the config loads successfully and the chain preserves the declared order

#### Scenario: Malformed entry rejected

- **WHEN** config contains a `fallbackModels` entry without a colon (e.g. `"gpt-4o"`) or with an empty provider or model segment
- **THEN** config loading fails with a validation error identifying the invalid entry

#### Scenario: Feature disabled by default

- **WHEN** config omits `fallbackModels` or sets it to an empty list
- **THEN** no fallback middleware is activated and model failures propagate unchanged

### Requirement: Fallback activates only on provider-side failures

The system SHALL switch to the next fallback model when the primary model
fails after retries are exhausted with a provider-side error: HTTP 408, 429,
500, 502, 503, 504, or a network/timeout error. The system SHALL NOT fall
back on HTTP 400, 401, 403, 404 errors or on user cancellation (abort).

#### Scenario: Server error triggers fallback

- **WHEN** the primary model call fails with HTTP 500 or 503 after retries are exhausted
- **THEN** the system retries the call on the next model in the chain and the caller receives a successful response

#### Scenario: Timeout triggers fallback

- **WHEN** the primary model call fails with a timeout or network error (e.g. connection refused)
- **THEN** the system retries the call on the next model in the chain

#### Scenario: Client error does not trigger fallback

- **WHEN** the primary model call fails with HTTP 400 (bad request)
- **THEN** the error propagates to the caller unchanged and no fallback model is invoked

#### Scenario: User cancellation does not trigger fallback

- **WHEN** the primary model call is aborted by the user
- **THEN** the abort error propagates and no fallback model is invoked

### Requirement: Fallback models use their own provider credentials

Each fallback model SHALL be constructed from the named provider's own
configuration in the `providers` config section (base URL, credentials, rate
limits), with only the model name overridden. No credentials SHALL be
hardcoded or carried in the fallback chain entries.

#### Scenario: Fallback resolves provider config

- **WHEN** a fallback entry references a provider configured under `providers`
- **THEN** the fallback model is built with that provider's credentials and endpoint, and the configured model name

#### Scenario: Unknown provider fails at startup

- **WHEN** a fallback entry references a provider that is not present in the `providers` config
- **THEN** the error is raised when the fallback chain is constructed (startup), not during an outage

### Requirement: Telemetry and structured warning on fallback activation

The system SHALL emit a telemetry event and log a warning through the
structured logger whenever a fallback activates. Log and telemetry payloads
SHALL contain model identifiers and error metadata only — never message
content or PII.

#### Scenario: Fallback activation is observed

- **WHEN** a fallback activates
- **THEN** a telemetry event is emitted and a warning is logged with the from/to model identifiers and the triggering error metadata

#### Scenario: No activation on success

- **WHEN** the primary model call succeeds
- **THEN** no fallback telemetry event or warning is emitted

### Requirement: Exhausted chain propagates the last error

When every model in the fallback chain fails with fallback-triggering errors,
the system SHALL log an error and propagate the last error to the caller.
When a fallback model fails with a non-fallback error (e.g. 400), the system
SHALL propagate that error immediately without trying further models.

#### Scenario: All fallbacks exhausted

- **WHEN** the primary model and every fallback model fail with provider-side errors
- **THEN** the last error is propagated to the caller and an error is logged

#### Scenario: Fallback fails with a client error

- **WHEN** a fallback model fails with HTTP 400
- **THEN** that error is propagated immediately and remaining fallback models are not tried

### Requirement: Per-subagent fallback chain override

The system SHALL accept an optional `subAgentsFallbackModels` configuration
section mapping subagent names to ordered `provider:model` lists. A subagent
with an override SHALL use its own chain; a subagent without an override
SHALL inherit the global chain behavior. An explicit empty list SHALL disable
fallback for that subagent.

#### Scenario: Override applies to the named subagent

- **WHEN** `subAgentsFallbackModels` defines a chain for subagent "research"
- **THEN** the "research" subagent's model failures fall back through its own chain

#### Scenario: Absent key inherits global chain

- **WHEN** `subAgentsFallbackModels` has no entry for a subagent
- **THEN** that subagent is governed by the global `fallbackModels` chain

#### Scenario: Empty override disables fallback for the subagent

- **WHEN** `subAgentsFallbackModels` defines an empty list for a subagent
- **THEN** that subagent performs no fallback even when a global chain is configured

### Requirement: Fallback does not bypass guard middleware

The fallback middleware SHALL be positioned in the agent middleware stack so
that retry, rate-limit, and PII-redaction middleware run ahead of the fallback
path; activating a fallback SHALL NOT bypass them.

#### Scenario: Retries exhaust before fallback

- **WHEN** the primary model fails repeatedly
- **THEN** the retry middleware exhausts its retries before the fallback middleware activates

#### Scenario: PII redaction still applies

- **WHEN** a fallback model call is made
- **THEN** the request passes through the PII-redaction middleware as it does for the primary model
