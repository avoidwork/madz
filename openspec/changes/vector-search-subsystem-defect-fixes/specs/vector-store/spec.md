# Spec Delta: vector-store

## ADDED Requirements

### Requirement: Vector store records embedding model identity
The system SHALL record the embedding model id and dimension in a one-row `meta` table when the store is initialized, and SHALL verify at search time that the query embedder's model identity matches the stored identity, reporting a clear error on mismatch instead of returning silently wrong results.

#### Scenario: Model identity recorded on init
- **WHEN** the vector store is initialized with an embedder that exposes `modelId` and `dim`
- **THEN** a `meta` table row records the model id and dimension

#### Scenario: Search with mismatched model errors
- **WHEN** a search is run with a query embedder whose `modelId` differs from the stored model id
- **THEN** the search returns a structured error describing the mismatch
- **AND** no results are returned

### Requirement: Embedding dimension is defined once
The system SHALL define the embedding dimension in exactly one module and import it everywhere, so the embedder and store cannot drift apart.

#### Scenario: Single dimension source
- **WHEN** the embedder and the vector store are loaded
- **THEN** both reference the same exported dimension constant
- **AND** no duplicate literal definition exists

## REMOVED Requirements

### Requirement: insertFtsChunks two-phase write
**Reason:** `insertFtsChunks` has zero callers; FTS rows are written inline in `insertOne` within the same transaction as the vector insert. The export implies a two-phase write that does not exist and is a trap for future callers.
**Migration:** None required — no callers exist. FTS rows continue to be written by `insertOne`.

## MODIFIED Requirements

### Requirement: Vector store queries via KNN MATCH
The system SHALL support KNN queries using the `vec0` virtual table `MATCH` syntax, returning results joined with chunk metadata. In hybrid mode the store SHALL return the fused RRF score on each result row as `score`.

#### Scenario: KNN query returns top-N results
- **WHEN** a query embedding vector and a top-K value are provided
- **THEN** the system returns up to K results, each with `id`, `file_path`, `line_start`, `line_end`, `content`, and `distance`
- **AND** results are ordered by ascending distance

#### Scenario: Hybrid results carry the RRF score
- **WHEN** a hybrid search returns results
- **THEN** each result includes a `score` field holding the fused RRF score
- **AND** `score` values are monotonically non-increasing across the returned rows
- **AND** a row matched by both vector and fulltext has a higher `score` than a row matched by only one source