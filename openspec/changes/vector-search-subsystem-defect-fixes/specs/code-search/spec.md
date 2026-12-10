# Spec Delta: code-search

## MODIFIED Requirements

### Requirement: codeSearch tool returns structured results
The system SHALL return results with file path, line range, content snippet, and a `score` field whose meaning is documented per mode: the RRF score in hybrid mode (higher is better), cosine distance in vector mode (lower is better), and bm25 rank in fulltext mode (lower is better).

#### Scenario: Results include metadata
- **WHEN** a codeSearch query returns results
- **THEN** each result includes `file_path`, `line_start`, `line_end`, `content`
- **AND** in `vector` mode, `score` is the cosine distance
- **AND** in `fulltext` mode, `score` is the bm25 rank
- **AND** in `hybrid` mode, `score` is the fused RRF score and is monotonically non-increasing across rows
- **AND** the tool returns a structured object `{ ok: true, results, count }` where `results` is an array of result objects and `count` is the number of results

#### Scenario: Score direction is documented
- **WHEN** the `codeSearch` tool description is read
- **THEN** it states the score direction for each of the three modes

#### Scenario: Search failure returns structured error
- **WHEN** a codeSearch query fails (unknown project, store open failure, embed failure, search failure, model identity mismatch)
- **THEN** the tool returns a structured object `{ ok: false, error }` describing the failure

## ADDED Requirements

### Requirement: codeSearch tool reuses the embedder across calls
The system SHALL memoize the query embedder at module scope keyed by its configuration (model and API key), so repeated searches do not reconstruct the embedder.

#### Scenario: Repeated searches reuse the embedder
- **WHEN** two codeSearch queries run with the same embedder configuration
- **THEN** the second query reuses the embedder created for the first
- **AND** query embedding latency after the first search is under 10 ms

#### Scenario: Config change produces a new embedder
- **WHEN** a codeSearch query runs with a different model or API key than a previous query
- **THEN** a new embedder is created for the new configuration