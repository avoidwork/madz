# code-search Specification

## Purpose
TBD - created by archiving change sqlite-vec-code-search. Update Purpose after archive.

## Requirements

### Requirement: codeSearch tool accepts natural language query

The system SHALL provide a `codeSearch` tool that accepts a natural language query string and optional parameters including a `mode` parameter.

#### Scenario: Basic query with default parameters

- **WHEN** a user invokes `codeSearch` with a query string
- **THEN** the tool embeds the query using the configured embedding provider
- **AND** returns the top 5 most similar code chunks by default
- **AND** the mode defaults to `vector` for backward compatibility

#### Scenario: Query with custom top-K and file filter

- **WHEN** a user invokes `codeSearch` with a query string, `topK: 10`, and `fileFilter: "src/tools/*.js"`
- **THEN** the tool returns up to 10 results filtered to files matching the glob pattern

#### Scenario: Query in fulltext mode

- **WHEN** a user invokes `codeSearch` with `mode: "fulltext"` and a query string
- **THEN** the tool passes the query directly to FTS5 MATCH
- **AND** returns results ranked by FTS5 relevance

#### Scenario: Query in hybrid mode

- **WHEN** a user invokes `codeSearch` with `mode: "hybrid"` and a query string
- **THEN** the tool runs both vector and FTS searches
- **AND** returns merged results via RRF

### Requirement: codeSearch tool returns structured results

The system SHALL return results with file path, line range, content snippet, and a `score` whose meaning depends on the search mode, together with the mode-specific raw metrics.

#### Scenario: Results include metadata

- **WHEN** a codeSearch query returns results
- **THEN** each result includes `filePath`, `lineStart`, `lineEnd`, `content`, and `score`
- **AND** in `vector` mode, `score` is the cosine distance
- **AND** in `fulltext` mode, `score` is the bm25 rank
- **AND** in `hybrid` mode, `score` is the reciprocal-rank-fusion score, with `source` annotating which retrievals matched
- **AND** the tool returns a structured object `{ ok: true, results, count }` where `results` is an array of result objects and `count` is the number of results

#### Scenario: Search failure returns structured error

- **WHEN** a codeSearch query fails (unknown project, store open failure, embed failure, search failure)
- **THEN** the tool returns a structured object `{ ok: false, error }` describing the failure

### Requirement: codeSearch tool handles empty index gracefully

The system SHALL return a clear message when no chunks have been indexed.

#### Scenario: Query with empty index

- **WHEN** codeSearch is invoked but no code has been indexed yet
- **THEN** the tool returns a structured object `{ ok: false, error }` indicating the index is empty and suggesting the user run indexing first

### Requirement: Search results carry a comparable score per mode

The system SHALL return a `score` on every search result whose meaning is documented per mode, and SHALL NOT return scores drawn from incompatible scales within a single result set.

#### Scenario: Hybrid mode returns the fused score

- **WHEN** a search runs in hybrid mode
- **THEN** each result carries the reciprocal-rank-fusion score used to order the results
- **AND** scores are monotonically non-increasing across the returned rows

#### Scenario: Vector mode returns cosine distance

- **WHEN** a search runs in vector mode
- **THEN** each result's `score` is the cosine distance

#### Scenario: Fulltext mode returns the bm25 rank

- **WHEN** a search runs in fulltext mode
- **THEN** each result's `score` is the bm25 rank

#### Scenario: Score direction is documented

- **WHEN** a caller reads the tool description
- **THEN** it states whether higher or lower is better for each mode
