# piscina-worker-indexing Specification

## Purpose
TBD - created by archiving change piscina-worker-indexing. Update Purpose after archive.

## Requirements

### Requirement: indexCode dispatches indexing to a Piscina worker pool

The system SHALL run the `indexCode` tool's indexing work in a Piscina worker pool rather than inline on the main event loop.

#### Scenario: indexCode dispatches project config to the pool

- **WHEN** the `indexCode` tool is invoked with a configured project
- **THEN** it dispatches the project's plain config (dbPath, rootDir, include, exclude, chunkSize, chunkOverlap, maxFileSize, force) to a Piscina pool
- **AND** it awaits the pool's result

#### Scenario: indexCode returns formatted indexing results

- **WHEN** the pool returns a successful result
- **THEN** the tool returns a structured object `{ ok: true, results }` where `results` is an array of per-project objects carrying the indexer's breakdown

#### Scenario: indexCode handles pool errors gracefully

- **WHEN** the pool rejects with an error
- **THEN** the tool returns a per-project entry `{ name, error }` within the `results` array
- **AND** the overall result is still `{ ok: true, results }` so partial failures are reported per project

#### Scenario: indexCode handles no configured projects

- **WHEN** the `indexCode` tool is invoked but no vector projects are configured
- **THEN** the tool returns a structured object `{ ok: false, error }` indicating no projects are configured

### Requirement: Worker entry file creates store and embedder internally

The system SHALL provide a worker entry file that accepts plain project config and creates the vector store and embedder internally before calling `reindex`.

#### Scenario: Worker creates store and embedder from config

- **WHEN** the worker receives a plain config object
- **THEN** it creates the vector store via `createVectorStore(dbPath, { fulltext, ftsTokenize })`
- **AND** it creates the embedder via `createEmbedder({ model })`
- **AND** it calls `reindex(store, embedder, { rootDir, include, exclude, chunkSize, chunkOverlap, maxFileSize, force })`
- **AND** it returns the indexer's result

#### Scenario: Jobs for the same database remain serialized

- **WHEN** two indexing jobs target the same database path
- **THEN** they run one after the other rather than concurrently

### Requirement: Independent projects index concurrently

The system SHALL index configured vector projects concurrently when more than one is requested, since each project writes to its own database.

#### Scenario: Multiple projects run in parallel

- **WHEN** the `indexCode` tool is invoked without a project filter and several projects are configured
- **THEN** the projects are indexed concurrently rather than one after another

#### Scenario: One project failing does not block the others

- **WHEN** indexing one project raises an error
- **THEN** the remaining projects still complete
- **AND** the failing project is reported as a per-project error entry

#### Scenario: Single-project behaviour is unchanged

- **WHEN** the `indexCode` tool is invoked with an explicit project name
- **THEN** only that project is indexed

### Requirement: Indexing reports elapsed time and a full breakdown

The system SHALL return the complete per-project breakdown produced by the indexer, including removed files and elapsed time, rather than a subset.

#### Scenario: Result includes removed count and elapsed time

- **WHEN** indexing completes for a project
- **THEN** the per-project result includes indexed, skipped, errors, removed, and elapsed time

### Requirement: Progress is reported through per-file pool tasks

The system SHALL surface indexing progress using a mechanism the worker pool actually supports. Progress SHALL NOT depend on a pool-level progress callback, which the installed pool version does not provide.

#### Scenario: Progress observed during a long run

- **WHEN** a large project is indexed
- **THEN** progress is reported at a bounded interval with files processed and files total

#### Scenario: No reliance on an unsupported pool API

- **WHEN** progress reporting is implemented
- **THEN** it does not require a progress callback or option that the worker pool does not expose
