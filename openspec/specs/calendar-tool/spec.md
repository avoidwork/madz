# calendar-tool Specification

## Purpose

Defines the calendar domain tool's exposed input schema and its per-action validation behavior, including how the schema serializes for external tool registries such as Azure AI Foundry.

## Requirements

### Requirement: Calendar tool schema is a flat object

The calendar tool SHALL expose its input schema as a single flat object whose first field is an `action` enum, so the serialized JSON schema is a plain object rather than a top-level `oneOf`/`anyOf` union.

#### Scenario: Schema serializes without a top-level union

- **WHEN** the calendar tool's schema is serialized to JSON
- **THEN** the resulting JSON schema is a plain object with an `action` enum field and no top-level `oneOf` or `anyOf`

### Requirement: Calendar tool validates per-action required fields

The calendar tool SHALL reject input that omits a field required by the selected action.

#### Scenario: Read action requires startDate

- **WHEN** a `read` action is submitted without `startDate`
- **THEN** validation fails

#### Scenario: Create action requires title, start, and end

- **WHEN** a `create` action is submitted without `title`, `start`, or `end`
- **THEN** validation fails

#### Scenario: Update action requires eventId

- **WHEN** an `update` action is submitted without `eventId`
- **THEN** validation fails

#### Scenario: Delete action requires eventId

- **WHEN** a `delete` action is submitted without `eventId`
- **THEN** validation fails

#### Scenario: Availability action requires startDate and duration

- **WHEN** an `availability` action is submitted without `startDate` or `duration`
- **THEN** validation fails

#### Scenario: Summary action requires startDate or eventId

- **WHEN** a `summary` action is submitted with neither `startDate` nor `eventId`
- **THEN** validation fails

### Requirement: Calendar tool accepts valid per-action input

The calendar tool SHALL accept input that satisfies the required fields for the selected action.

#### Scenario: Valid read action is accepted

- **WHEN** a `read` action is submitted with `startDate`
- **THEN** validation succeeds

#### Scenario: Valid create action is accepted

- **WHEN** a `create` action is submitted with `title`, `start`, and `end`
- **THEN** validation succeeds

#### Scenario: Valid update action is accepted

- **WHEN** an `update` action is submitted with `eventId`
- **THEN** validation succeeds

#### Scenario: Valid delete action is accepted

- **WHEN** a `delete` action is submitted with `eventId`
- **THEN** validation succeeds

#### Scenario: Valid availability action is accepted

- **WHEN** an `availability` action is submitted with `startDate` and `duration`
- **THEN** validation succeeds

#### Scenario: Valid summary action is accepted

- **WHEN** a `summary` action is submitted with `startDate` or `eventId`
- **THEN** validation succeeds

### Requirement: Calendar tool rejects unknown actions

The calendar tool SHALL reject input whose `action` value is not one of the supported actions.

#### Scenario: Unknown action is rejected

- **WHEN** an action value outside the supported set is submitted
- **THEN** validation fails
