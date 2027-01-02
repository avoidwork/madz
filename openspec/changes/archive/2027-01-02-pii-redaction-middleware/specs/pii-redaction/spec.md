# Spec: pii-redaction

## Purpose

Defines PII detection and redaction at the model-call boundary: configuration shape, middleware registration, detector validation, and strategy semantics.

## ADDED Requirements

### Requirement: PII Configuration Section
The system SHALL accept an optional `agent.pii` configuration section with `enabled` (boolean, default false) and `detectors` (array of `{ type, strategy, pattern? }`). When absent or `enabled` is false, no PII middleware is registered.

#### Scenario: PII disabled
- **WHEN** `agent.pii.enabled` is false or the section is absent
- **THEN** no PII middleware is registered and behavior is unchanged

#### Scenario: PII enabled with detectors
- **WHEN** `agent.pii.enabled` is true and `detectors` contains valid entries
- **THEN** one `piiMiddleware` is registered per detector

### Requirement: Detector Validation
Detectors naming an unknown type without a `pattern` SHALL be skipped with a warning rather than crashing. Built-in types (`email`, `credit_card`, `ip`, `mac_address`, `url`) do not require a pattern.

#### Scenario: Unknown type without pattern skipped
- **WHEN** a detector has `type: "custom_thing"` and no `pattern`
- **THEN** the detector is skipped with a warning and no middleware is registered for it

#### Scenario: Custom type with pattern accepted
- **WHEN** a detector has `type: "custom_thing"` and `pattern: "\\d{5}"`
- **THEN** a middleware is registered with the custom regex detector

### Requirement: Strategy Semantics
Each detector SHALL specify a strategy: `redact` (replace with placeholder), `mask` (partial reveal), `hash` (stable one-way hash), or `block` (refuse the call).

#### Scenario: Block strategy refuses the call
- **WHEN** a detector with `strategy: "block"` matches PII in content
- **THEN** the model call is refused with a `PIIDetectionError`

### Requirement: Middleware Ordering
PII middleware SHALL be registered before the token-budget middleware (outermost position among the conditional middlewares) so redaction happens before token counting.

#### Scenario: PII middleware position
- **WHEN** PII middleware is registered
- **THEN** it appears before `modelCallLimit`, `toolCallLimit`, retry middlewares, and `tokenBudgetMiddleware` in the middleware array