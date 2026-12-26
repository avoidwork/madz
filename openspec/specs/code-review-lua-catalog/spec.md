# code-review-lua-catalog Specification

## Purpose

The review-code skill provides a Lua rule catalog covering global variable leaks, nil handling, coroutine misuse, string concatenation in hot paths, and shadowed variables, so Lua files in an audited tree are classified and scored deterministically.

## Requirements

### Requirement: Lua files classified by the review-code skill

The review-code skill SHALL classify files with the `.lua` extension as Lua and audit them against the Lua rule catalog.

#### Scenario: Lua file is audited

- **WHEN** the review-code skill encounters a file with a `.lua` extension
- **THEN** it loads the Lua rule catalog and records findings for that file

#### Scenario: Unknown extension is skipped

- **WHEN** the review-code skill encounters a file whose extension is not in the Language Support table
- **THEN** it skips the file and logs a warning

### Requirement: Lua rule catalog covers Lua-specific defects

The Lua rule catalog SHALL include rules for global variable leaks, nil handling, coroutine misuse, string concatenation in hot paths, and shadowed variables, each with a fixed severity and a deterministic detection pattern.

#### Scenario: Global variable leak is detected

- **WHEN** a Lua file assigns to an undeclared global variable
- **THEN** the corresponding rule records a finding with its fixed severity

#### Scenario: Nil handling and coroutine defects are detected

- **WHEN** a Lua file contains an unsafe nil access or coroutine misuse pattern
- **THEN** the corresponding rule records a finding with its fixed severity

### Requirement: Lua findings are scored deterministically

The review-code skill SHALL apply the fixed severity weights to Lua findings when computing the directory health score, so Lua audits produce the same grade mapping as other languages.

#### Scenario: Lua findings affect the score

- **WHEN** Lua findings are recorded
- **THEN** the directory health score is computed from the fixed severity weights and mapped to a grade band
