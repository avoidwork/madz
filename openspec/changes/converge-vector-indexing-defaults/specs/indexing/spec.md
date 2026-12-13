# Spec Delta

## MODIFIED Requirements

### Requirement: Indexer scans project source files

The system SHALL scan project source files recursively, discovering files matching the configured include patterns. The scanning work SHALL run in a Piscina worker pool rather than inline on the main event loop, and directory traversal SHALL be governed by the exclude patterns rather than by a blanket dot-prefix skip. When no explicit include or exclude patterns are configured for a project, the system SHALL use the canonical default include and exclude lists exported by the shared file-filtering module, so that the CLI indexing path and the code-indexing tool path converge on the same defaults.

#### Scenario: Scan discovers source files

- **WHEN** the indexer scans the project root
- **THEN** it returns a list of file paths matching the configured include patterns
- **AND** it excludes directories matched by the configured exclude patterns

#### Scenario: Scan includes dot-directories that match

- **WHEN** the indexer scans a project containing a dot-directory whose files match the include patterns
- **THEN** those files appear in the returned list

#### Scenario: Scanning runs off the main event loop

- **WHEN** the `indexCode` tool invokes the indexer
- **THEN** the scanning work is dispatched to a Piscina worker pool
- **AND** the main event loop is not blocked during scanning

#### Scenario: CLI indexing uses canonical default excludes

- **WHEN** a vector project is indexed via the CLI path with no explicit `exclude` configured
- **THEN** the system applies the canonical default exclude list (including `coverage`, `dist`, `.venv`, `.cache`, `.next`, and `.turbo`), not a narrower drifted list

#### Scenario: Tool indexing uses canonical default excludes

- **WHEN** a vector project is indexed via the code-indexing tool with no explicit `exclude` configured
- **THEN** the system applies the same canonical default exclude list as the CLI path

#### Scenario: Explicit project excludes override defaults

- **WHEN** a vector project config specifies an explicit `exclude` list
- **THEN** the explicit list takes precedence over the canonical default excludes

#### Scenario: Explicit project includes override defaults

- **WHEN** a vector project config specifies an explicit `include` list
- **THEN** the explicit list takes precedence over the canonical default includes
