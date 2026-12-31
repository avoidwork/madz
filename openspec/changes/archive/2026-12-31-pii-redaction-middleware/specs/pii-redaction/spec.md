# Spec Delta: pii-redaction

## Purpose

PII detection and redaction at the model-call boundary. This capability defines how the harness scrubs personally identifiable information from user messages and tool results before they reach the LLM provider, with configurable detectors, strategies, and fail-safe behavior for unknown detector types.

## ADDED Requirements

### Requirement: Opt-in PII redaction configuration
The system SHALL expose an `agent.pii` configuration section with an `enabled` flag (default `false`) and a `detectors` list. Each detector SHALL specify a `type` (string), a `strategy` (one of `redact`, `mask`, `hash`, `block`), and an optional `pattern` (regex string) for custom detectors. When the section is absent or `enabled` is `false`, the system SHALL behave exactly as before — no PII middleware is registered.

#### Scenario: Default configuration registers nothing
- **WHEN** the config contains no `agent.pii` section (or `enabled: false`)
- **THEN** the agent middleware stack contains no PII middleware and messages reach the provider unmodified

#### Scenario: Enabled with default detectors
- **WHEN** `agent.pii.enabled` is `true` and `detectors` is omitted
- **THEN** the system registers redaction for email addresses and masking for credit card numbers

#### Scenario: Invalid strategy is rejected
- **WHEN** a detector specifies a strategy outside `redact`, `mask`, `hash`, `block`
- **THEN** config validation fails with a schema error

### Requirement: PII scrubbing before the model call
When PII redaction is enabled, the system SHALL apply each configured detector to user messages and tool results before every model call, replacing detected PII according to the detector's strategy. System prompts SHALL NOT be modified — they are operator-controlled.

#### Scenario: Email in a user message is redacted
- **WHEN** a user message contains an email address and the email detector uses the `redact` strategy
- **THEN** the model receives `[REDACTED_EMAIL]` in place of the address

#### Scenario: PII in a tool result is scrubbed
- **WHEN** a tool result contains PII matching a configured detector
- **THEN** the PII is transformed per that detector's strategy before the next model call

#### Scenario: Clean content passes through unchanged
- **WHEN** a message contains no PII matching any configured detector
- **THEN** the message content reaches the model byte-identical

#### Scenario: Multiple PII instances in one message
- **WHEN** a single message contains several PII matches for the same detector
- **THEN** every match is transformed, not only the first

### Requirement: Detection strategies
The system SHALL support four strategies per detector: `redact` (replace with a `[REDACTED_TYPE]` placeholder), `mask` (partially mask, preserving minimal readability), `hash` (deterministic pseudonymous hash), and `block` (raise an error when PII is detected).

#### Scenario: Hash strategy is deterministic
- **WHEN** the same PII value is hashed across two messages
- **THEN** both produce the same hash placeholder, enabling correlation without exposure

#### Scenario: Block strategy raises on detection
- **WHEN** a detector with the `block` strategy matches PII in a user message
- **THEN** the run raises a PII detection error identifying the type and match positions

### Requirement: Fail-safe handling of unknown detector types
The system SHALL NOT crash agent construction when a configured detector names an unknown type without a `pattern`. It SHALL log a warning identifying the skipped detector and continue registering the remaining detectors.

#### Scenario: Unknown type without pattern is skipped
- **WHEN** a detector specifies type `employee_id` with no `pattern`
- **THEN** a warning is logged, that detector is skipped, and the agent constructs successfully with the other detectors

#### Scenario: Custom pattern detector is registered
- **WHEN** a detector specifies type `employee_id` with a regex `pattern`
- **THEN** the system registers a middleware using that pattern as its detector