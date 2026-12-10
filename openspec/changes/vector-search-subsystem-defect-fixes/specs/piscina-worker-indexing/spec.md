# Spec Delta: piscina-worker-indexing

## MODIFIED Requirements

### Requirement: indexCode dispatches indexing to a Piscina worker pool
The system SHALL run the `indexCode` tool's indexing work in a Piscina worker pool rather than inline on the main event loop. Multiple configured projects SHALL be indexed concurrently, since each project writes to its own database.

#### Scenario: indexCode dispatches project config to the pool
- **WHEN** the `indexCode` tool is invoked with a configured project
- **THEN** it dispatches the project's plain config (dbPath, rootDir, include, exclude, chunkSize, chunkOverlap, maxFileSize, force) to a Piscina pool
- **AND** it awaits the pool's result

#### Scenario: Multiple projects index concurrently
- **WHEN** the `indexCode` tool is invoked with multiple configured projects
- **THEN** the projects are indexed concurrently
- **AND** neither project's database is corrupted by concurrent access

#### Scenario: indexCode returns formatted indexing results
- **WHEN** the pool returns a successful result
- **THEN** the tool returns a structured object `{ ok: true, results }` where `results` is an array of per-project objects `{ name, indexed, skipped, errors }`
- **AND** each result includes elapsed time and the `skippedByExclude` count

#### Scenario: indexCode handles pool errors gracefully
- **WHEN** the pool rejects with an error
- **THEN** the tool returns a per-project entry `{ name, error }` within the `results` array
- **AND** the overall result is still `{ ok: true, results }` so partial failures are reported per project

#### Scenario: indexCode handles no configured projects
- **WHEN** the `indexCode` tool is invoked but no vector projects are configured
- **THEN** the tool returns a structured object `{ ok: false, error }` indicating no projects are configured

### Requirement: Worker entry file creates store and embedder internally

The system SHALL provide a worker entry file that accepts plain project config and creates the vector store and embedder internally before calling `reindex`. Embedding work SHALL be parallelized across available cores while database writes remain transactional per file, so an interrupted run leaves no partially-written file.

#### Scenario: Worker creates store and embedder from config

- **WHEN** the worker receives a plain config object
- **THEN** it creates the vector store via `createVectorStore(dbPath, { fulltext, ftsTokenize })`
- **AND** it creates the embedder via `createEmbedder({ model })`
- **AND** it calls `reindex(store, embedder, { rootDir, include, exclude, chunkSize, chunkOverlap, maxFileSize, force })`
- **AND** it returns the `{ indexed, skipped, errors }` result

#### Scenario: Embedding runs in parallel with serialized writes

- **WHEN** a project with many files is indexed
- **THEN** embedding work utilizes more than one core
- **AND** each file's chunks are written to the store in a single transaction

#### Scenario: Interrupted run leaves no partial file

- **WHEN** indexing is interrupted mid-file
- **THEN** the store contains no file with a partial chunk set