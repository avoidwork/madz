# Spec Delta: indexing

## MODIFIED Requirements

### Requirement: Indexer scans project source files

The system SHALL scan project source files recursively, discovering files with recognized extensions (.js, .mjs, .cjs, .json, .yaml, .yml, .md, .html, .css). The scanning work SHALL run in a Piscina worker pool rather than inline on the main event loop. Dot-directories SHALL be walked when their contents match the include patterns; exclusion SHALL be governed by the exclude patterns and default excludes rather than a blanket dot-prefix skip.

#### Scenario: Scan discovers source files

- **WHEN** the indexer scans the project root
- **THEN** it returns a list of file paths matching recognized extensions
- **AND** it excludes node_modules, .git, .worktrees, and other configured ignore directories

#### Scenario: Dot-directory files matching includes are indexed

- **WHEN** the project's include patterns match files inside a dot-directory (e.g. `.github/instructions/**/*.md`)
- **THEN** those files are discovered and indexed

#### Scenario: Default-excluded dot-directories remain excluded

- **WHEN** the indexer scans a tree containing `.git/`, `.venv/`, and `node_modules/`
- **THEN** none of their contents are indexed

#### Scenario: Scanning runs off the main event loop

- **WHEN** the `indexCode` tool invokes the indexer
- **THEN** the scanning work is dispatched to a Piscina worker pool
- **AND** the main event loop is not blocked during scanning

### Requirement: Indexer tracks file mtimes

The system SHALL track the modification time (mtime) of each indexed file and skip files whose mtime has not changed since last index. The mtime tracking SHALL run in a Piscina worker pool. The reindex trigger configuration hash SHALL include the embedding model id and dimension, so changing either forces a full reindex.

#### Scenario: Unchanged file is skipped

- **WHEN** the indexer runs a second time on a project with no file changes
- **THEN** no files are re-embedded
- **AND** the indexer reports that all files are up to date

#### Scenario: Changed file is re-indexed

- **WHEN** a file's mtime is newer than the stored mtime
- **THEN** the file is re-chunked and re-embedded
- **AND** old chunks for that file are replaced via upsert

#### Scenario: Model change forces full reindex

- **WHEN** the indexer runs with a different embedding model id or dimension than the stored configuration hash
- **THEN** every file is re-indexed regardless of mtime

### Requirement: Indexer provides progress reporting

The system SHALL report progress during indexing, indicating which file is being processed and the total count, and SHALL forward progress callbacks end-to-end from the indexer through the worker to the tool.

#### Scenario: Progress output during indexing

- **WHEN** the indexer is processing files
- **THEN** it outputs progress messages like `[3/42] src/vector/store.js`

#### Scenario: Progress callback is invoked per file

- **WHEN** `reindex` is called with an `onProgress` callback
- **THEN** the callback is invoked once per processed file with the file index, total count, and path

## ADDED Requirements

### Requirement: Indexer reports exclusion counts

The system SHALL report the number of files skipped by exclusion in its result, so coverage gaps are observable.

#### Scenario: Result includes skippedByExclude

- **WHEN** a reindex completes
- **THEN** the result includes a `skippedByExclude` count of files skipped by exclude patterns