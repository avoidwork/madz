# Spec Delta: code-chunking

## MODIFIED Requirements

### Requirement: Chunker splits files into fixed-size blocks with overlap
The system SHALL split source files into chunks sized to the embedding model's token limit, targeting a configurable token budget (default 384 tokens against the model's 512-token maximum) with configurable overlap between consecutive chunks. Token offsets SHALL map back to accurate `lineStart`/`lineEnd` source line numbers. The overlap region SHALL fall inside the embedded window of the following chunk.

#### Scenario: Chunks respect the model token limit
- **WHEN** a source file with long lines (averaging well over 512 tokens per 96 lines) is chunked
- **THEN** every produced chunk contains no more than the configured token budget
- **AND** tokenizing each chunk's content verifies the limit is not exceeded

#### Scenario: Default chunking with 96-line blocks and 16-line overlap
- **WHEN** a 200-line source file is chunked with default settings (96 lines, 16 overlap)
- **THEN** three chunks are produced: lines 1-96, lines 81-176, lines 161-200
- **AND** each chunk has `file_path`, `line_start`, `line_end`, and `content` fields

#### Scenario: Overlap sits inside the embedded window
- **WHEN** consecutive chunks are produced with overlap
- **THEN** the overlap region of a chunk appears at the start of the following chunk's embedded content
- **AND** the overlap is not discarded by model truncation

#### Scenario: Line numbers remain accurate
- **WHEN** a chunk is produced with `lineStart` and `lineEnd`
- **THEN** selecting those lines from the source file yields exactly the text that was embedded

#### Scenario: File smaller than chunk size
- **WHEN** a 50-line source file is chunked with default settings
- **THEN** a single chunk is produced covering lines 1-50

## ADDED Requirements

### Requirement: Chunker strips license-header boilerplate
The system SHALL strip a leading license-header comment block from a file before chunking, when the block matches a recognizable license pattern, and SHALL keep `lineStart`/`lineEnd` accurate after stripping.

#### Scenario: License header is removed
- **WHEN** a file begins with a multi-line license comment block (e.g. a copyright/confidentiality header)
- **THEN** no chunk contains the license header text
- **AND** the first chunk's `lineStart`/`lineEnd` still point at the correct source lines

#### Scenario: Non-license leading comment is preserved
- **WHEN** a file begins with a long comment block that does not match a license pattern
- **THEN** the file is chunked unchanged

## ADDED Requirements

### Requirement: Chunker skips empty and whitespace-only chunks
The system SHALL NOT emit chunks whose content is empty after trimming.

#### Scenario: Whitespace-only file produces no chunks
- **WHEN** a file containing only newlines or whitespace is chunked
- **THEN** the chunker returns an empty array
- **AND** the file is counted as skipped rather than indexed

#### Scenario: Empty string behavior unchanged
- **WHEN** an empty string is chunked
- **THEN** the chunker returns an empty array