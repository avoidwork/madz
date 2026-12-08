# issue-label-taxonomy Specification

## Purpose

Defines the fixed set of valid GitHub issue category labels the create-issue skill may apply, and the rules that map an issue description to one of them.

## Requirements

### Requirement: Fixed label allowlist

The create-issue skill SHALL only apply labels from the fixed allowlist: `bug`, `feature`, `chore`, `docs`, `test`. It MUST NOT apply any label outside this set.

#### Scenario: Filing an issue with a valid category label
- **WHEN** the create-issue skill creates an issue
- **THEN** the applied label is one of `bug`, `feature`, `chore`, `docs`, `test`

#### Scenario: Rejecting a label outside the allowlist
- **WHEN** a categorization would produce a label outside the allowlist
- **THEN** the skill falls back to the closest allowed label rather than applying the invalid one

### Requirement: Five-way categorization

The create-issue skill SHALL categorize each issue into exactly one of the five allowlist types using the structured decision tool when available, with criteria mapping each type to its definition:

- `bug` — defect or unexpected behavior
- `feature` — new capability, enhancement, or improvement
- `chore` — maintenance, cleanup, or refactoring
- `docs` — documentation changes
- `test` — test coverage improvements

#### Scenario: Decision tool available
- **WHEN** the harness provides a structured-decision tool
- **THEN** the skill uses it to choose among the five types

#### Scenario: Uncertain categorization
- **WHEN** the description does not clearly fit any single type
- **THEN** the skill defaults to `feature`

### Requirement: Pipeline compatibility

The expanded taxonomy SHALL NOT break the scan-issues or fix-issue pipelines. scan-issues filters on `approved` and `in progress` labels only; fix-issue categorization SHALL recognize all five types.

#### Scenario: scan-issues filtering
- **WHEN** scan-issues lists approved issues
- **THEN** issues with any of the five category labels are included or excluded solely by the `approved`/`in progress` filters

#### Scenario: fix-issue routing
- **WHEN** fix-issue inspects an issue's labels for categorization
- **THEN** all five category labels are recognized in the priority order
