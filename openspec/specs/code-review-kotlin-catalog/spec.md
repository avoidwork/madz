# code-review-kotlin-catalog Specification

## Purpose

The review-code skill provides a Kotlin rule catalog covering null safety, coroutine misuse, data class pitfalls, and Java interop hazards, so Kotlin files in an audited tree are classified and scored deterministically.

## Requirements

### Requirement: Kotlin files classified by the review-code skill

The review-code skill SHALL classify files with the `.kt` and `.kts` extensions as Kotlin and audit them against the Kotlin rule catalog.

#### Scenario: Kotlin file is audited

- **WHEN** the review-code skill encounters a file with a `.kt` or `.kts` extension
- **THEN** it loads the Kotlin rule catalog and records findings for that file

#### Scenario: Unknown extension is skipped

- **WHEN** the review-code skill encounters a file whose extension is not in the Language Support table
- **THEN** it skips the file and logs a warning

### Requirement: Kotlin rule catalog covers Kotlin-specific defects

The Kotlin rule catalog SHALL include rules for null safety violations (platform types, `!!` abuse), coroutine misuse (GlobalScope, missing structured concurrency), data class pitfalls (mutable properties, equals/hashCode), and Java interop hazards, each with a fixed severity and a deterministic detection pattern.

#### Scenario: Null safety violation is detected

- **WHEN** a Kotlin file uses `!!` or a platform type without a null check
- **THEN** the corresponding rule records a finding with its fixed severity

#### Scenario: Coroutine misuse and data class pitfalls are detected

- **WHEN** a Kotlin file uses `GlobalScope` or a mutable data class property
- **THEN** the corresponding rule records a finding with its fixed severity

### Requirement: Kotlin findings are scored deterministically

The review-code skill SHALL apply the fixed severity weights to Kotlin findings when computing the directory health score, so Kotlin audits produce the same grade mapping as other languages.

#### Scenario: Kotlin findings affect the score

- **WHEN** Kotlin findings are recorded
- **THEN** the directory health score is computed from the fixed severity weights and mapped to a grade band
