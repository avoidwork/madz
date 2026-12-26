# code-review-scala-catalog Specification

## Purpose

The review-code skill provides a Scala rule catalog covering Option handling, pattern match exhaustiveness, implicit conversions, mutable state in concurrent code, and resource management, so Scala files in an audited tree are classified and scored deterministically.

## Requirements

### Requirement: Scala files classified by the review-code skill

The review-code skill SHALL classify files with the `.scala` and `.sbt` extensions as Scala and audit them against the Scala rule catalog.

#### Scenario: Scala file is audited

- **WHEN** the review-code skill encounters a file with a `.scala` or `.sbt` extension
- **THEN** it loads the Scala rule catalog and records findings for that file

#### Scenario: Unknown extension is skipped

- **WHEN** the review-code skill encounters a file whose extension is not in the Language Support table
- **THEN** it skips the file and logs a warning

### Requirement: Scala rule catalog covers Scala-specific defects

The Scala rule catalog SHALL include rules for Option handling (avoiding None dereference), pattern match exhaustiveness, implicit conversions, mutable state in concurrent code, and resource management (using blocks), each with a fixed severity and a deterministic detection pattern.

#### Scenario: Option dereference is detected

- **WHEN** a Scala file dereferences an Option without a safe accessor
- **THEN** the corresponding rule records a finding with its fixed severity

#### Scenario: Non-exhaustive match and mutable state defects are detected

- **WHEN** a Scala file contains a non-exhaustive pattern match or mutable state in concurrent code
- **THEN** the corresponding rule records a finding with its fixed severity

### Requirement: Scala findings are scored deterministically

The review-code skill SHALL apply the fixed severity weights to Scala findings when computing the directory health score, so Scala audits produce the same grade mapping as other languages.

#### Scenario: Scala findings affect the score

- **WHEN** Scala findings are recorded
- **THEN** the directory health score is computed from the fixed severity weights and mapped to a grade band
