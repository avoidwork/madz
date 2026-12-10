# code-chunking Specification

## Purpose
TBD - created by archiving change sqlite-vec-code-search. Update Purpose after archive.

## Requirements

### Requirement: Chunker splits files into fixed-size blocks with overlap

The system SHALL split source files into chunks bounded by a configurable token budget with configurable overlap between consecutive chunks, such that no chunk exceeds the embedding model's token limit.

#### Scenario: Default chunking with 96-line blocks and 16-line overlap

- **WHEN** a 200-line source file is chunked with default settings (96 lines, 16 overlap)
- **THEN** three chunks are produced: lines 1-96, lines 81-176, lines 161-200
- **AND** each chunk has `file_path`, `line_start`, `line_end`, and `content` fields

#### Scenario: File smaller than chunk size

- **WHEN** a 50-line source file is chunked with default settings
- **THEN** a single chunk is produced covering lines 1-50

#### Scenario: Chunking a file larger than the token budget

- **WHEN** a source file whose token count exceeds the configured budget is chunked
- **THEN** multiple chunks are produced, each within the token budget
- **AND** each chunk has `filePath`, `lineStart`, `lineEnd`, and `content` fields

#### Scenario: File smaller than the token budget

- **WHEN** a source file whose token count is within the configured budget is chunked
- **THEN** a single chunk is produced covering the whole file

### Requirement: Chunker skips binary files

The system SHALL detect and skip binary files based on file extension and content inspection.

#### Scenario: Binary file is skipped

- **WHEN** a `.png` or `.jpg` file is passed to the chunker
- **THEN** the chunker returns an empty array for that file

### Requirement: Chunker skips files exceeding size limit

The system SHALL skip files larger than a configurable maximum size (default 500KB).

#### Scenario: Large file is skipped

- **WHEN** a file larger than 500KB is passed to the chunker
- **THEN** the chunker returns an empty array for that file

### Requirement: Chunks are sized to the embedding model's token limit

The system SHALL split source files by token count rather than line count, targeting a token budget that leaves headroom under the embedding model's `model_max_length`, and SHALL map token offsets back to accurate source line numbers.

#### Scenario: Chunk token count stays under the model limit

- **WHEN** a source file with long lines is chunked
- **THEN** every returned chunk tokenizes to at or below the configured token limit
- **AND** no chunk is silently truncated by the embedding pipeline

#### Scenario: Oversized content is split, not truncated

- **WHEN** a contiguous region of a file exceeds the token limit
- **THEN** the chunker emits multiple chunks covering that region
- **AND** no content is dropped

#### Scenario: Line numbers remain accurate

- **WHEN** a chunk is produced
- **THEN** its `lineStart` and `lineEnd` select exactly the text that was embedded

### Requirement: Chunk overlap sits inside the embedded window

The system SHALL position the overlap region so that it falls within the tokens actually sent to the embedding model.

#### Scenario: Overlap survives embedding

- **WHEN** consecutive chunks are produced with a non-zero overlap
- **THEN** the overlapping text lies inside the embedded window of both chunks
- **AND** the overlap contributes to both vectors

### Requirement: Empty and whitespace-only chunks are not emitted

The system SHALL NOT emit chunks whose content is empty after trimming.

#### Scenario: Newline-only file produces no chunks

- **WHEN** a file containing only a newline is chunked
- **THEN** an empty array is returned

#### Scenario: Whitespace-only file produces no chunks

- **WHEN** a file containing only spaces and newlines is chunked
- **THEN** an empty array is returned

#### Scenario: Empty input behaviour is unchanged

- **WHEN** an empty string is chunked
- **THEN** an empty array is returned
