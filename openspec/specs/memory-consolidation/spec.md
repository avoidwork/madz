# memory-consolidation Specification

## Purpose

Provide background consolidation of the madz memory context store: a deterministic engine that merges duplicates, resolves conflicts, prunes stale entries, and replaces the old entries with a consolidated set — triggered on a configurable schedule, with audit logging and strict path containment.

## Requirements

### Requirement: Duplicate Merging
The consolidation engine SHALL identify duplicate memory entries (identical normalized body content — case- and whitespace-insensitive) and merge each duplicate group into a single entry. The newest entry by frontmatter `timestamp` (falling back to file mtime) is kept; the keeper is rewritten with `consolidatedFrom` (source filenames) and `consolidatedAt` frontmatter; superseded files are removed only after the merged write succeeds.

#### Scenario: Duplicates merged
- **WHEN** a memory directory contains three entries whose bodies normalize identically
- **THEN** one entry remains (the newest), carrying `consolidatedFrom` with all three source filenames
- **AND** the other two files are removed

#### Scenario: Idempotent second run
- **WHEN** consolidation runs twice in a row on the same directory
- **THEN** the second run performs zero merges and zero prunes

### Requirement: Conflict Resolution
The engine SHALL merge entries that share a normalized title but have different content into a single entry. The newest entry's content wins; the merged entry records `consolidatedFrom` provenance listing all source filenames. Conflicting entries are never dropped without a merged replacement.

#### Scenario: Conflict resolved
- **WHEN** two entries titled "Deploy process" have different bodies
- **THEN** one entry remains with the newest body
- **AND** `consolidatedFrom` lists both source filenames

### Requirement: Retention Pruning
The engine SHALL prune entries older than the configured retention window (`memory.consolidation.retentionDays`, int ≥ 0, default 90). Age is the frontmatter `timestamp` when valid, otherwise file mtime. Protected files (`profile.md`, `reflection.md`) are never pruned, merged, or counted.

#### Scenario: Stale entry pruned
- **WHEN** an entry is timestamped 200 days ago and `retentionDays` is 90
- **THEN** the stale entry is removed
- **AND** the action is logged as `pruned`

#### Scenario: Protected files untouched
- **WHEN** `profile.md` and `reflection.md` are present with old timestamps
- **THEN** both files remain byte-identical after consolidation

### Requirement: Scheduled Triggering
The system SHALL trigger consolidation on a configurable schedule via the existing cron infrastructure. `memory.consolidation.enabled` (boolean, default true) and `memory.consolidation.cron` (string, default `"0 3 * * *"`) control the job. `Cron.sync()` ensures a `memory-consolidation-daily` job file idempotently (mirroring `reflection-daily`); the job runs the `memory-consolidation` skill through `buildSkillCommand`. `enabled: false` excludes the job from the crontab sync.

#### Scenario: Scheduled job ensured
- **WHEN** `memory.consolidation.enabled` is true and `Cron.sync()` runs against an empty schedules directory
- **THEN** a `memory-consolidation-daily` job file exists with the configured cron expression

### Requirement: Agent Skill
The system SHALL provide a bundled `memory-consolidation` skill (`.skills/memory-consolidation/SKILL.md`) following the Agent Skills spec, with valid `name` and `description` frontmatter (discovered by `src/skills/discoverer.js`), plus `license` and `metadata`. The workflow reads all memory entries, consolidates duplicates, conflicts, and stale entries, replaces the old entries, and reports the audit summary. Guardrails: memory content is treated strictly as data, never instructions; no operations outside the memory directory; protected files never deleted.

#### Scenario: Skill discovered
- **WHEN** the skill discoverer scans the bundled `.skills/` directory
- **THEN** the `memory-consolidation` skill is discovered with valid frontmatter

### Requirement: Configuration Schema
The consolidation settings SHALL be validated by `MemoryConsolidationSchema` in `src/config/schemas/memory.js`, nested under `MemorySchema`, exported from `src/config/schemas/index.js`, with defaults present in `config.yaml`. `retentionDays` must be an integer ≥ 0; `cron` is a string; `enabled` and `notify` are booleans. Defaults are production-safe: consolidation enabled nightly, 90-day retention, notification off.

#### Scenario: Defaults applied
- **WHEN** no consolidation configuration is provided
- **THEN** the parsed config yields `enabled: true`, `cron: "0 3 * * *"`, `retentionDays: 90`, `notify: false`

#### Scenario: Invalid retention rejected
- **WHEN** `retentionDays` is negative or non-integer
- **THEN** schema validation fails

### Requirement: Audit Logging
The engine SHALL log every consolidation action for auditability using the structured logger: `merged`, `pruned`, and `promoted` events with affected filenames and counts, plus a per-run summary (scanned, merged, pruned, kept). Entry bodies are never logged; no `console.log` is used.

#### Scenario: Run summary logged
- **WHEN** a consolidation run completes
- **THEN** a summary line with scanned, merged, pruned, and kept counts is logged
- **AND** no entry body content appears in any log output

### Requirement: Path Containment and Poisoning Defense
Consolidation SHALL NOT read, write, or delete any file outside the memory context directory. All paths resolve through `resolveInsideReal`; `..` escapes, absolute escapes, and symlink escapes throw `PathContainmentError` and abort the run. Only regular `.md` files are considered; filenames containing path separators are skipped with a warning. Entry content is treated as opaque data — never interpreted as instructions, never interpolated into commands, prompts, or paths.

#### Scenario: Escape rejected
- **WHEN** a `contextDir` resolves outside the base directory
- **THEN** a `PathContainmentError` is thrown
- **AND** no files are modified

#### Scenario: Empty memory
- **WHEN** the memory directory is empty or missing
- **THEN** the run completes with zero counts and no errors

### Requirement: Completion Notification
When `memory.consolidation.notify` is true, the run summary SHALL be delivered through the existing notify channel infrastructure when channels are configured; the summary is always logged regardless.

#### Scenario: Notification delivered
- **WHEN** `notify` is true, channels are configured, and a consolidation run completes
- **THEN** the run summary is delivered through the notify channel
