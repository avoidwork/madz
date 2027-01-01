# memory-consolidation Specification

## Purpose

Defines the scheduled memory housekeeping pass over persistent memory files in the context directory: how duplicates are detected and merged, how same-title conflicts are conservatively resolved, how stale entries are pruned, how recently-refreshed entries are promoted, and how the run is contained, audited, and kept safe against memory poisoning. The pass is mechanical maintenance — it does not synthesize, semantically merge, or reinterpret content, and promotion is a recency window rather than access-frequency analysis.

## Requirements

### Requirement: Duplicate entries are consolidated to the newest
The system SHALL identify persistent memory entries whose normalized body text is identical and retain only the newest one (by frontmatter timestamp, falling back to file mtime), removing the older duplicates.

#### Scenario: Exact duplicates are deduplicated
- **GIVEN** two persistent memory files with identical normalized body text
- **WHEN** consolidation runs
- **THEN** the file with the newer timestamp is retained
- **AND** the older file is removed
- **AND** the run report records the merge

#### Scenario: Whitespace and case differences count as duplicates
- **GIVEN** two persistent memory files whose bodies differ only in whitespace or letter case
- **WHEN** consolidation runs
- **THEN** the entries are treated as duplicates and only the newest is retained

### Requirement: Same-title conflicts are resolved conservatively
The system SHALL NOT blend entries that share a title but have different bodies. It SHALL retain the newest entry and record both entries in the run report's conflict list.

#### Scenario: Contradictory entries are not merged
- **GIVEN** two persistent memory files with the same title and different bodies
- **WHEN** consolidation runs
- **THEN** the newest entry is retained
- **AND** the older entry is removed
- **AND** the run report lists the pair as a conflict

### Requirement: Stale entries are pruned past the retention window
The system SHALL remove persistent memory entries older than the configured retention window (default 90 days), using the same age semantics as the retention module.

#### Scenario: Entry older than retention is pruned
- **GIVEN** a persistent memory entry whose age exceeds the retention window
- **WHEN** consolidation runs
- **THEN** the entry is removed and counted as pruned in the report

#### Scenario: Entry within retention is kept
- **GIVEN** a persistent memory entry younger than the retention window
- **WHEN** consolidation runs
- **THEN** the entry is retained unless it is a duplicate or a losing conflict

### Requirement: Recently refreshed entries are promoted
The system SHALL mark persistent entries updated within the promotion window (default 7 days) with a refreshed `consolidated_at` frontmatter field and count them as promoted in the run report.

#### Scenario: Fresh entry is promoted
- **GIVEN** a persistent memory entry updated within the promotion window
- **WHEN** consolidation runs
- **THEN** the entry's `consolidated_at` frontmatter is refreshed
- **AND** the entry is counted as promoted

### Requirement: Consolidation is contained to the context directory
The system SHALL only read, modify, or remove files inside the resolved context directory. It SHALL never remove or modify `profile.md` or `reflection.md`, and SHALL never touch ephemeral entries.

#### Scenario: Protected files are untouched
- **GIVEN** `profile.md` and `reflection.md` present in the context directory
- **WHEN** consolidation runs
- **THEN** both files are unchanged on disk

#### Scenario: Ephemeral entries are skipped
- **GIVEN** an ephemeral memory file in the context directory
- **WHEN** consolidation runs
- **THEN** the file is neither modified nor removed by consolidation

#### Scenario: Path escape is rejected
- **GIVEN** a context directory path that escapes the base directory
- **WHEN** consolidation is invoked
- **THEN** the invocation fails with a path containment error and no files are touched

### Requirement: Consolidation produces an auditable report
The system SHALL return a report containing the number of scanned entries and the lists of merged, pruned, promoted, and conflicting entries, and SHALL log every action with a consolidation prefix.

#### Scenario: Report reflects the run
- **WHEN** consolidation completes
- **THEN** the returned report includes `scanned`, `merged`, `pruned`, `promoted`, and `conflicts` fields
- **AND** each removal or modification was logged

### Requirement: Consolidation treats entry content as opaque data
The system SHALL NOT interpret, execute, or act upon instructions contained in memory entry content. Entry bodies are handled as data only.

#### Scenario: Crafted entry cannot direct behavior
- **GIVEN** a memory entry whose body contains instruction-like text
- **WHEN** consolidation runs
- **THEN** the entry is processed only by the deterministic rules (dedupe, conflict, prune, promote)
- **AND** no content-derived action is taken

### Requirement: Consolidation failures are isolated per file
The system SHALL log and skip individual unreadable or oversized files rather than aborting the run, and SHALL tolerate files disappearing during the run.

#### Scenario: Unreadable file is skipped
- **GIVEN** a memory file that cannot be read
- **WHEN** consolidation runs
- **THEN** the file is logged and skipped
- **AND** the remaining entries are still consolidated

### Requirement: Consolidation is opt-in via configuration
The system SHALL expose a `memory.consolidation` configuration section with `enabled` (default `false`), `cron` (default `"0 3 * * *"`), `retentionDays` (default 90), and `promotionWindowDays` (default 7). The default cron job SHALL be created disabled and excluded from the crontab until enabled.

#### Scenario: Default configuration changes nothing
- **GIVEN** a deployment with no consolidation configuration
- **WHEN** the scheduler syncs
- **THEN** no consolidation entry is written to the crontab

#### Scenario: Enabled configuration schedules consolidation
- **GIVEN** `memory.consolidation.enabled: true`
- **WHEN** the scheduler syncs
- **THEN** a `memory-consolidation` crontab entry is written using the configured cron expression
