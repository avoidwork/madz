# reindex-command Specification

## Purpose

Provides the user-facing ability to reindex a project's vector index on demand via a `/reindex` command, and a config-gated automatic reindex when a project is selected from the projects view.

## Requirements

### Requirement: User can reindex the active project

The system SHALL provide a `/reindex` command that reindexes the active project's vector index when the active project is configured for indexing.

#### Scenario: Reindex a configured project

- **WHEN** the user runs `/reindex` with an active project that is configured in `vector.projects`
- **THEN** the system reindexes that project's vector index and reports the number of files indexed, skipped, and any errors

#### Scenario: Reindex with no active project

- **WHEN** the user runs `/reindex` with no active project selected
- **THEN** the system reports that no active project is set and does not attempt to index

#### Scenario: Reindex a project not configured for indexing

- **WHEN** the user runs `/reindex` with an active project that is not configured in `vector.projects`
- **THEN** the system reports that the project is not configured for indexing and does not attempt to index

### Requirement: Reindex supports a force flag

The system SHALL support a `--force` flag on the `/reindex` command that forces a full rebuild, ignoring stored content hashes and stat snapshots.

#### Scenario: Force a full rebuild

- **WHEN** the user runs `/reindex --force`
- **THEN** the system reindexes all files in the project, ignoring incremental tracking

### Requirement: Reindex resolves the project by its root directory

The system SHALL resolve the active project path to a configured `vector.projects` name by matching the resolved `rootDir`, so that the same project indexes identically regardless of how its path is expressed.

#### Scenario: Match by resolved root directory

- **WHEN** the active project path matches the resolved `rootDir` of a configured vector project
- **THEN** the system reindexes that configured project

### Requirement: Auto-reindex on project select is config-gated

The system SHALL reindex a project automatically when it is selected from the projects view only when the `vector.autoIndexOnSelect` config flag is enabled, and SHALL default this flag to disabled.

#### Scenario: Auto-reindex enabled

- **WHEN** `vector.autoIndexOnSelect` is enabled and the user selects a configured project
- **THEN** the system reindexes the selected project

#### Scenario: Auto-reindex disabled by default

- **WHEN** `vector.autoIndexOnSelect` is not set (or is false) and the user selects a project
- **THEN** the system does not trigger a reindex
