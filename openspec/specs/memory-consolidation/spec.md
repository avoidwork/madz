# memory-consolidation Specification

## Purpose

Provides a scheduled background pass that consolidates the memory store by deduplicating equivalent entries, pruning stale ephemeral memories, and promoting repeatedly-confirmed ephemeral entries to durable status.

## Requirements

### Requirement: Deduplicate equivalent memory entries
The consolidation pass SHALL identify memory entries whose body content is equivalent (after trimming whitespace) and remove all but the most recent entry (by mtime) in each equivalence group.

#### Scenario: Two entries with identical body content
- **WHEN** two memory files contain the same body text (ignoring leading/trailing whitespace)
- **THEN** the older file is removed and the newer file is retained

#### Scenario: All entries are unique
- **WHEN** no two memory files share equivalent body content
- **THEN** no files are removed by the dedupe operation

#### Scenario: Empty memory directory
- **WHEN** the memory directory contains no files
- **THEN** the dedupe operation is a no-op and returns zero

### Requirement: Prune stale ephemeral entries
The consolidation pass SHALL remove ephemeral memory entries (frontmatter `ephemeral: true` or filename prefix `ephemeral-`) whose mtime exceeds the configured `retentionDays`.

#### Scenario: Ephemeral entry older than retention window
- **WHEN** an ephemeral entry's mtime is older than `retentionDays` days ago
- **THEN** the entry is removed

#### Scenario: Ephemeral entry younger than retention window
- **WHEN** an ephemeral entry's mtime is within `retentionDays` days
- **THEN** the entry is retained

#### Scenario: Non-ephemeral entry older than retention window
- **WHEN** a durable (non-ephemeral) entry's mtime exceeds `retentionDays`
- **THEN** the entry is NOT removed by the prune operation

### Requirement: Promote repeatedly-confirmed ephemeral entries
The consolidation pass SHALL promote an ephemeral entry to durable status when its title appears in at least two entries within the `promotionWindowDays` window.

#### Scenario: Title confirmed multiple times within promotion window
- **WHEN** an ephemeral entry's title appears in ≥2 memory files created within `promotionWindowDays`
- **THEN** the most recent entry has its ephemeral flag removed (promoted to durable)

#### Scenario: Title confirmed only once
- **WHEN** an ephemeral entry's title appears in only one file
- **THEN** the entry is NOT promoted

#### Scenario: Confirmations outside promotion window
- **WHEN** duplicate titles exist but the older ones are outside `promotionWindowDays`
- **THEN** the entry is NOT promoted

### Requirement: Protected files are never modified
The consolidation pass SHALL never remove or modify `profile.md` or `reflection.md` regardless of age, content, or ephemeral status.

#### Scenario: Protected file is old and ephemeral-looking
- **WHEN** profile.md or reflection.md exists in the memory directory
- **THEN** it is never removed or modified by any consolidation operation

### Requirement: Consolidation is idempotent
Running the consolidation pass twice in succession SHALL produce the same store state as running it once.

#### Scenario: Run consolidation twice
- **WHEN** the consolidation pass completes and is immediately run again
- **THEN** the second run produces zero mutations (deduped=0, pruned=0, promoted=0)

### Requirement: All mutations are logged
The consolidation pass SHALL log every mutation with the entry key (filename) and the operation type (dedupe, prune, or promote).

#### Scenario: Entry is removed by dedupe
- **WHEN** a duplicate entry is removed
- **THEN** a log entry is emitted with the filename and operation "dedupe"

#### Scenario: Entry is removed by prune
- **WHEN** a stale ephemeral entry is removed
- **THEN** a log entry is emitted with the filename and operation "prune"

#### Scenario: Entry is promoted
- **WHEN** an ephemeral entry is promoted to durable
- **THEN** a log entry is emitted with the filename and operation "promote"

### Requirement: Consolidation is configurable and opt-in
The system SHALL provide a `memory.consolidation` configuration section with `enabled` (default false), `cron` (default "0 3 * * *"), `retentionDays` (default 90), and `promotionWindowDays` (default 7).

#### Scenario: Consolidation disabled by default
- **WHEN** no consolidation configuration is provided
- **THEN** the consolidation pass is not scheduled and does not run

#### Scenario: Consolidation enabled with custom settings
- **WHEN** `memory.consolidation.enabled` is set to true with custom cron and retention values
- **THEN** the consolidation pass is scheduled on the configured cron expression
