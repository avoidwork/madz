# code-review-c-cpp-catalog Specification

## Purpose

The review-code skill provides a C/C++ rule catalog covering memory safety, undefined behavior, resource leaks, integer overflow, format string vulnerabilities, and common CWE classes, so C/C++ files in an audited tree are classified and scored deterministically.

## Requirements

### Requirement: C/C++ files classified by the review-code skill

The review-code skill SHALL classify files with the extensions `.c`, `.h`, `.cpp`, `.hpp`, `.cc`, `.cxx`, and `.hxx` as C/C++ and audit them against the C/C++ rule catalog.

#### Scenario: C/C++ file is audited

- **WHEN** the review-code skill encounters a file with a C/C++ extension
- **THEN** it loads the C/C++ rule catalog and records findings for that file

#### Scenario: Unknown extension is skipped

- **WHEN** the review-code skill encounters a file whose extension is not in the Language Support table
- **THEN** it skips the file and logs a warning

### Requirement: C/C++ rule catalog covers memory safety and undefined behavior

The C/C++ rule catalog SHALL include rules for memory safety (buffer overflow, use-after-free, double-free), undefined behavior, resource leaks, integer overflow, and format string vulnerabilities, each with a fixed severity and a deterministic detection pattern.

#### Scenario: Memory-safety defect is detected

- **WHEN** a C/C++ file contains a buffer overflow, use-after-free, or double-free pattern
- **THEN** the corresponding rule records a finding with its fixed severity

#### Scenario: Integer overflow and format string defects are detected

- **WHEN** a C/C++ file contains an integer overflow or an unsafe format string pattern
- **THEN** the corresponding rule records a finding with its fixed severity

### Requirement: C/C++ findings are scored deterministically

The review-code skill SHALL apply the fixed severity weights to C/C++ findings when computing the directory health score, so C/C++ audits produce the same grade mapping as other languages.

#### Scenario: C/C++ findings affect the score

- **WHEN** C/C++ findings are recorded
- **THEN** the directory health score is computed from the fixed severity weights and mapped to a grade band
