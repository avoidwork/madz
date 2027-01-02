# indexing Specification

## Purpose
TBD - created by archiving change sqlite-vec-code-search. Update Purpose after archive.

## Requirements

### Requirement: Indexer scans project source files

The system SHALL scan project source files recursively, discovering files matching the configured include patterns. The scanning work SHALL run in a Piscina worker pool rather than inline on the main event loop, and directory traversal SHALL be governed by the exclude patterns rather than by a blanket dot-prefix skip.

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

### Requirement: Indexer tracks file mtimes

The system SHALL track the modification time (mtime) of each indexed file and skip files whose mtime has not changed since last index. The mtime tracking SHALL run in a Piscina worker pool.

#### Scenario: Unchanged file is skipped

- **WHEN** the indexer runs a second time on a project with no file changes
- **THEN** no files are re-embedded
- **AND** the indexer reports that all files are up to date

#### Scenario: Changed file is re-indexed

- **WHEN** a file's mtime is newer than the stored mtime
- **THEN** the file is re-chunked and re-embedded
- **AND** old chunks for that file are replaced via upsert

### Requirement: Indexer provides progress reporting

The system SHALL report progress during indexing, indicating how many files have been processed out of the total.

#### Scenario: Progress output during indexing

- **WHEN** the indexer is processing a large file set
- **THEN** it emits progress reporting at a bounded interval
- **AND** the output includes files processed and files total

#### Scenario: Small repositories stay quiet

- **WHEN** the indexer processes a small file set
- **THEN** progress output does not flood the log

### Requirement: Indexer includes dot-directories matched by the patterns

The system SHALL NOT skip dot-prefixed directories unconditionally. Directory traversal SHALL be governed solely by the configured exclude patterns, so that dot-directories matching the include patterns are indexed.

#### Scenario: Dot-directory matching include patterns is indexed

- **WHEN** a file inside a dot-directory matches an include pattern and no exclude pattern
- **THEN** the file is discovered and indexed

#### Scenario: Genuinely unwanted dot-directories remain excluded

- **WHEN** the indexer scans a tree containing `.git`, `.venv`, or `node_modules`
- **THEN** those directories are excluded by the default exclude patterns

#### Scenario: Exclusions are observable

- **WHEN** the indexer completes a scan
- **THEN** the result reports how many files were skipped by exclusion

### Requirement: Reindex cache key includes the embedding model identity

The system SHALL include the embedding model identifier and vector dimension in the configuration hash that gates incremental indexing, so that changing the model invalidates the cache and forces a full reindex.

#### Scenario: Model swap forces a full reindex

- **WHEN** `reindex` runs with a different embedding model identifier than the cached configuration hash
- **THEN** every file is re-indexed rather than skipped by mtime

#### Scenario: Dimension change forces a full reindex

- **WHEN** `reindex` runs with a different embedding dimension than the cached configuration hash
- **THEN** every file is re-indexed

#### Scenario: Unchanged configuration preserves incremental behaviour

- **WHEN** `reindex` runs with the same model identifier, dimension, and chunking configuration as the cached hash
- **THEN** unchanged files are skipped by mtime as before

### Requirement: Indexer uses the canonical default file filters

The system SHALL use the canonical `DEFAULT_INCLUDE` and `DEFAULT_EXCLUDE` constants from `src/vector/fileFilters.js` as the default include and exclude patterns for vector indexing, applied consistently across all indexing entry points so the same project indexes identically regardless of path. Explicit per-project overrides SHALL take precedence over these defaults.

#### Scenario: Default exclude list is applied consistently

- **WHEN** a project is indexed via the CLI path or the tool path without explicit include/exclude overrides
- **THEN** both paths apply the same canonical default exclude list
- **AND** the same set of files is indexed in both cases

#### Scenario: Explicit overrides take precedence

- **WHEN** a project config specifies explicit include/exclude patterns
- **THEN** those explicit patterns are used instead of the defaults
- **AND** the defaults do not override the explicit configuration

### Requirement: Reindex can be triggered by user command or project selection

The system SHALL allow reindexing to be triggered by a user command and by project selection, in addition to the existing `code` tool `index` action.

#### Scenario: Reindex via user command

- **WHEN** the user runs the `/reindex` command
- **THEN** the system reindexes the active project's vector index

#### Scenario: Reindex on project selection

- **WHEN** the user selects a project and `vector.autoIndexOnSelect` is enabled
- **THEN** the system reindexes the selected project's vector index
