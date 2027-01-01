# hitl-decision-validation Specification

## Purpose

Per-tool allowed decisions for HITL interrupts: the validation module, interrupt payload enhancement, config schema, and resume-path enforcement that ensures only declared decisions are accepted.

## Requirements

### Requirement: Interrupt config schema models per-tool allowedDecisions

The system SHALL provide a Zod schema in `src/config/schemas/interrupt.js` that models an `interrupt` configuration section. The section contains a map of tool names to objects with an `allowedDecisions` array of non-empty, unique strings. The schema SHALL use `.strict()` and default to an empty object. The schema SHALL be exported from `src/config/schemas/index.js`, imported into `src/config/config.js`, and wired into the root `ConfigSchema`. A corresponding `interrupt:` section SHALL be added to `config.yaml`.

#### Scenario: Schema validates a valid configuration
- **WHEN** the config contains `interrupt.tools.file.allowedDecisions: ["approve", "deny"]`
- **THEN** the schema parses successfully and the values are accessible

#### Scenario: Schema rejects an empty decision string
- **WHEN** the config contains `interrupt.tools.file.allowedDecisions: [""]`
- **THEN** the schema rejects the configuration

#### Scenario: Schema defaults to empty when absent
- **WHEN** the config has no `interrupt` section
- **THEN** the schema defaults to an empty object with no tool declarations

### Requirement: Decision validation function fails closed

The system SHALL provide a `validateDecision(decision, allowedDecisions)` function in `src/shared/decisionValidation.js` that returns the decision if it is a non-empty string found exactly (case-sensitive) in the `allowedDecisions` array. The function SHALL throw an `Error` with a descriptive message if the decision is not in the set, is not a string, is empty, or if the allowed set is empty. The function SHALL never default to approve.

#### Scenario: Valid decision is accepted
- **WHEN** `validateDecision("approve", ["approve", "deny"])` is called
- **THEN** the function returns `"approve"`

#### Scenario: Undeclared decision is refused
- **WHEN** `validateDecision("escalate", ["approve", "deny"])` is called
- **THEN** the function throws an Error indicating the decision is not allowed

#### Scenario: Non-string decision is refused
- **WHEN** `validateDecision(42, ["approve", "deny"])` is called
- **THEN** the function throws an Error indicating the decision must be a string

#### Scenario: Empty allowed set is refused
- **WHEN** `validateDecision("approve", [])` is called
- **THEN** the function throws an Error indicating the allowed set is empty

#### Scenario: Null decision is refused
- **WHEN** `validateDecision(null, ["approve", "deny"])` is called
- **THEN** the function throws an Error indicating the decision is required

### Requirement: Interrupt payload carries allowedDecisions

The `surfaceInterrupt` function in `src/stream/interrupt.js` SHALL pass through the `allowedDecisions` field from the interrupt value when present. The emitted event SHALL include `allowedDecisions` as an optional array field so the client can render exactly those options.

#### Scenario: Interrupt with allowedDecisions surfaces them
- **WHEN** an interrupt value contains `allowedDecisions: ["approve", "modify", "deny"]`
- **THEN** the emitted event includes `allowedDecisions: ["approve", "modify", "deny"]`

#### Scenario: Interrupt without allowedDecisions omits the field
- **WHEN** an interrupt value has no `allowedDecisions` field
- **THEN** the emitted event does not include an `allowedDecisions` field

### Requirement: Resume path validates against declared decisions

When a tool declares `allowedDecisions`, the resume path SHALL validate the incoming decision against the declared set before accepting it. If the decision is not in the set, the resume SHALL be refused with a clear error. Tools with no declared `allowedDecisions` SHALL keep the current approve/deny behaviour (backward compatible).

#### Scenario: Valid resume decision proceeds
- **WHEN** a tool declares `allowedDecisions: ["approve", "deny"]` and the resume carries `"approve"`
- **THEN** the resume proceeds normally

#### Scenario: Invalid resume decision is refused
- **WHEN** a tool declares `allowedDecisions: ["approve", "deny"]` and the resume carries `"escalate"`
- **THEN** the resume is refused with an error

#### Scenario: Tool with no declaration uses default behaviour
- **WHEN** a tool has no `allowedDecisions` declaration
- **THEN** the resume accepts any decision (current approve/deny behaviour)

### Requirement: Empty allowedDecisions is rejected at construction

An interrupt constructed with an empty `allowedDecisions` array SHALL be rejected at construction time. An interrupt with no valid answers is a programming error and must not be silently accepted.

#### Scenario: Empty array triggers construction error
- **WHEN** an interrupt is constructed with `allowedDecisions: []`
- **THEN** an error is thrown indicating the allowed set must not be empty
