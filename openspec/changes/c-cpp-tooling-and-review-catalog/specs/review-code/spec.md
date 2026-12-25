# review-code

## ADDED Requirements

### Requirement: C/C++ files are classified and audited

The skill SHALL classify files with the extensions `.c`, `.h`, `.cpp`, `.hpp`, `.cc`, `.cxx`, and `.hxx` as C/C++ and audit them against the C/C++ rule catalog, rather than skipping them as an unknown language.

#### Scenario: A C source file is audited

- **WHEN** an audited directory tree contains a `.c` file
- **THEN** the skill classifies it as C/C++ and applies the C/C++ rule catalog to it

#### Scenario: A C++ header is audited

- **WHEN** an audited directory tree contains a `.hpp` file
- **THEN** the skill classifies it as C/C++ and applies the C/C++ rule catalog to it

#### Scenario: No C/C++ file is silently skipped

- **WHEN** an audited directory tree contains only C/C++ files
- **THEN** the skill produces findings for them instead of reporting no auditable files

### Requirement: C/C++ rule catalog has fixed severities

The C/C++ rule catalog SHALL define rules with fixed severities drawn from the existing severity scheme, and SHALL cover memory safety, undefined behavior, resource leaks, integer overflow, format-string vulnerabilities, and command injection. Severity MUST NOT be re-graded by judgment at audit time.

#### Scenario: A rule fires with its catalog severity

- **WHEN** a C/C++ file matches a catalog rule's detection pattern
- **THEN** the finding is recorded with that rule's fixed severity and contributes to the score using the fixed weights

#### Scenario: Detection patterns are concrete

- **WHEN** the C/C++ rule catalog is read
- **THEN** every grep-detectable rule ships a concrete detection pattern, and every structural rule ships explicit all-must-hold criteria

### Requirement: C/C++ is registered in the skill's language table

The skill's Language Support table SHALL list C/C++ with its extensions and a pointer to its rule catalog, and the skill's frontmatter SHALL advertise C/C++ among the supported languages.

#### Scenario: The table lists C/C++

- **WHEN** the skill's Language Support table is read
- **THEN** a C/C++ row lists the C/C++ extensions and the C/C++ rule catalog path

#### Scenario: The frontmatter advertises C/C++

- **WHEN** the skill's frontmatter is read
- **THEN** the description and compatibility lines list C/C++ among the supported languages

### Requirement: C/C++ rules are verified against fixtures

The project SHALL ship C/C++ fixture files containing known defects and a test that verifies the C/C++ rule catalog's rules fire against them, so that the catalog cannot silently rot.

#### Scenario: Fixtures produce findings

- **WHEN** the test runs the C/C++ rule catalog against the fixture files
- **THEN** each fixture defect produces a finding with the expected rule ID

#### Scenario: Clean fixtures produce no findings

- **WHEN** the test runs the C/C++ rule catalog against a defect-free C/C++ fixture
- **THEN** no findings are produced