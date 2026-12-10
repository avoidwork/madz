# vector-index-observability Specification

## Purpose

Observability for the vector indexing pipeline: how far a long-running index has progressed, what it did when it finished, and where its coverage silently stops. Indexing a large repository can run for a long time with no output at all, and files excluded by pattern are invisible from the outside — both make an operator unable to tell a healthy slow run from a broken one.

## Requirements

### Requirement: Indexing emits bounded progress during a long run

The system SHALL emit progress while indexing a large file set, at an interval bounded so that small repositories produce no noise.

#### Scenario: Progress during a large index

- **WHEN** indexing processes a large file set
- **THEN** progress is reported at a bounded interval
- **AND** each report includes files processed and files total

#### Scenario: No flooding on a small index

- **WHEN** indexing processes a small file set
- **THEN** progress output is suppressed or minimal

### Requirement: Index results report elapsed time and a full breakdown

The system SHALL report, per project, the complete outcome of an indexing run rather than a subset of the counters the indexer produces.

#### Scenario: Completed run reports what it did

- **WHEN** indexing completes for a project
- **THEN** the result includes indexed, skipped, errors, removed, and elapsed time

#### Scenario: Errors are inspectable

- **WHEN** some files fail to index
- **THEN** the result exposes the failure count and enough detail to identify the failing files

### Requirement: Exclusion-driven coverage gaps are observable

The system SHALL report how many files were skipped by exclusion, so that a coverage gap caused by exclude patterns is visible rather than silent.

#### Scenario: Skipped-by-exclusion count reported

- **WHEN** the indexer completes a scan
- **THEN** the result reports the number of files skipped by exclusion

#### Scenario: Gap is distinguishable from an empty repository

- **WHEN** a project's include patterns match nothing after exclusion
- **THEN** the result makes it possible to tell that apart from a repository with no source files
