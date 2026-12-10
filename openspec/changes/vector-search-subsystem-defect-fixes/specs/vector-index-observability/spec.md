# Spec Delta: vector-index-observability

## Purpose
Observability of long-running vector index operations: progress reporting with rate and ETA, elapsed-time and skip/error breakdown in results, and operator documentation for the vector subsystem.

## ADDED Requirements

### Requirement: Long index runs emit periodic progress
The system SHALL emit structured progress during indexing at a sane interval (at least every 10 seconds or every 100 files) including files done, files total, current rate, and ETA, and SHALL NOT flood output for small repositories.

#### Scenario: Progress emitted on a long run
- **WHEN** an index run is expected to take longer than 10 seconds
- **THEN** progress output is emitted at least every 10 seconds
- **AND** each progress line includes files done, files total, rate, and ETA

#### Scenario: Small runs are not flooded
- **WHEN** a small repository (fewer than 100 files) is indexed
- **THEN** progress output does not exceed one line per 100 files

### Requirement: Index result includes elapsed time and breakdown
The system SHALL include elapsed time and the skip/error breakdown in the final result of an index run.

#### Scenario: Final result reports what was done
- **WHEN** an index run completes
- **THEN** the result includes elapsed time, indexed count, skipped count, error count, and `skippedByExclude` count

### Requirement: Vector subsystem is documented
The system SHALL provide operator documentation (`docs/vector-search.md`) covering what is indexed per project and where the database lives, the chunking and embedding model with its token limit, how to run a full reindex and its expected duration, what invalidates the mtime cache, the three search modes and what `score` means in each, and known limits. The `code` tool description SHALL link to it.

#### Scenario: Documentation exists and is accurate
- **WHEN** an operator reads `docs/vector-search.md`
- **THEN** it accurately describes the current chunking, embedding, reindex, and search behavior of the code

#### Scenario: Tool description links to documentation
- **WHEN** the `code` tool description is read
- **THEN** it references `docs/vector-search.md`