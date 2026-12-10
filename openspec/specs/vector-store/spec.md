# vector-store Specification

## Purpose
TBD - created by archiving change sqlite-vec-code-search. Update Purpose after archive.

## Requirements

### Requirement: Vector store initializes schema on first use

The system SHALL create the `code_chunks` table, `vec_code_chunks` virtual table, and optionally the `fts_code_chunks` FTS5 virtual table when the vector store is first initialized.

#### Scenario: Schema creation on init

- **WHEN** the vector store is initialized
- **THEN** a `code_chunks` table exists with columns: `id INTEGER PRIMARY KEY`, `file_path TEXT NOT NULL`, `line_start INTEGER NOT NULL`, `line_end INTEGER NOT NULL`, `content TEXT NOT NULL`
- **AND** a `vec_code_chunks` virtual table exists using `vec0` with `id integer primary key`, `embedding float[384] distance_metric=cosine`
- **AND** when `fulltext: true`, an `fts_code_chunks` virtual table exists using FTS5 with `porter unicode61` tokenizer

### Requirement: Vector store inserts chunks with embeddings

The system SHALL accept a chunk with its embedding vector and insert it into all active tables atomically.

#### Scenario: Insert chunk with embedding

- **WHEN** a code chunk and its 384-dim Float32Array embedding are provided
- **THEN** a row is inserted into `code_chunks` with the chunk metadata
- **AND** a row is inserted into `vec_code_chunks` with the embedding
- **AND** when `fulltext: true`, a row is inserted into `fts_code_chunks` with the content

### Requirement: Vector store queries via KNN MATCH

The system SHALL support KNN queries using the `vec0` virtual table `MATCH` syntax, returning results joined with chunk metadata.

#### Scenario: KNN query returns top-N results

- **WHEN** a query embedding vector and a top-K value are provided
- **THEN** the system returns up to K results, each with `id`, `filePath`, `lineStart`, `lineEnd`, `content`, and `distance`
- **AND** results are ordered by ascending distance

### Requirement: Vector store supports incremental upsert by file path

The system SHALL replace all chunks for a given file path when re-indexing, removing stale chunks from all active tables before inserting new ones.

#### Scenario: Upsert replaces old chunks for a file

- **WHEN** chunks are inserted for a file path that already has chunks in the store
- **THEN** all existing chunks for that file path are deleted from `code_chunks`, `vec_code_chunks`, and `fts_code_chunks` before the new chunks are inserted

### Requirement: Hybrid search exposes the fused score

The system SHALL include the reciprocal-rank-fusion score on each row returned by hybrid search, so that callers can rank and threshold on the value that actually ordered the results.

#### Scenario: Fused score present on every row

- **WHEN** hybrid search returns results
- **THEN** every row carries a `score` field holding its fused RRF score
- **AND** rows are ordered by descending score

#### Scenario: A row matched by both retrievals scores higher

- **WHEN** the same chunk is returned by both the vector and full-text retrievals
- **THEN** its fused score exceeds that of a chunk matched by only one retrieval

### Requirement: Embedding dimension has a single definition

The system SHALL define the embedding dimension in exactly one place, with other modules importing it rather than redeclaring the constant.

#### Scenario: Dimension is imported, not duplicated

- **WHEN** the vector store needs the embedding dimension
- **THEN** it resolves the value from the embedder module's export
- **AND** no second literal definition of the same constant exists
