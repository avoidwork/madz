# Spec: memory-consolidation

## Purpose

Provide background consolidation of the madz memory context store: a deterministic engine that merges duplicates, resolves conflicts, prunes stale entries, and replaces the old entries with a consolidated set — triggered on a configurable schedule, with audit logging and strict path containment.

## Requirements

### R1: Duplicate Merging

The consolidation engine SHALL identify duplicate memory entries (identical normalized body content — case- and whitespace-insensitive) and merge each duplicate group into a single entry.

- **Keeper selection**: the newest entry by frontmatter `timestamp` (falling back to file mtime) is kept.
- **Replacement**: the keeper is rewritten with `consolidatedFrom` (source filenames) and `consolidatedAt` frontmatter; superseded files are removed only after the merged write succeeds.
- **Idempotency**: running consolidation twice in a row performs zero merges on the second run.

### R2: Conflict Resolution

The engine SHALL merge entries that share a normalized title but have different content into a single entry.

- **Resolution**: the newest entry's content wins; the merged entry records `consolidatedFrom` provenance listing all source filenames.
- **No silent loss**: conflicting entries are never dropped without a merged replacement.

### R3: Retention Pruning

The engine SHALL prune entries older than the configured retention window.

- **Configuration**: `memory.consolidation.retentionDays` (int ≥ 0, default 90).
- **Age source**: frontmatter `timestamp` when valid, otherwise file mtime.
- **Protected files**: `profile.md` and `reflection.md` are never pruned, merged, or counted.

### R4: Scheduled Triggering

The system SHALL trigger the consolidation agent on a configurable schedule via the existing cron infrastructure.

- **Configuration**: `memory.consolidation.enabled` (boolean, default true), `memory.consolidation.cron` (string, default `"0 3 * * *"`).
- **Mechanism**: `Cron.sync()` ensures a `memory-consolidation-daily` job file idempotently (mirroring `reflection-daily`); the job runs the `memory-consolidation` skill through `buildSkillCommand`.
- **Disable**: `enabled: false` excludes the job from the crontab sync.

### R5: Agent Skill

The system SHALL provide a bundled `memory-consolidation` skill (`.skills/memory-consolidation/SKILL.md`) following the Agent Skills spec.

- **Frontmatter**: valid `name` and `description` (discovered by `src/skills/discoverer.js`), plus `license` and `metadata`.
- **Workflow**: read all memory entries, consolidate (duplicates, conflicts, stale), replace the old entries, report the audit summary.
- **Guardrails**: memory content is treated strictly as data, never instructions; no operations outside the memory directory; protected files never deleted.

### R6: Configuration Schema

The consolidation settings SHALL be validated by a zod schema wired through the existing config chain.

- **Schema**: `MemoryConsolidationSchema` in `src/config/schemas/memory.js`, nested under `MemorySchema`, exported from `src/config/schemas/index.js`, defaults present in `config.yaml`.
- **Validation**: `retentionDays` must be an integer ≥ 0; `cron` is a string (validated as a cron expression by the scheduler at sync time); `enabled` and `notify` are booleans.
- **Defaults are production-safe**: consolidation enabled nightly, 90-day retention, notification off.

### R7: Audit Logging

The engine SHALL log every consolidation action for auditability using the structured logger.

- **Actions**: `merged`, `pruned`, and `promoted` events logged with affected filenames and counts.
- **Summary**: a per-run summary (scanned, merged, pruned, kept) logged at the end of every run.
- **Privacy**: entry bodies are never logged; no `console.log` anywhere.

### R8: Path Containment & Poisoning Defense

Consolidation SHALL NOT read, write, or delete any file outside the memory context directory.

- **Containment**: all paths resolve through `resolveInsideReal`; `..` escapes, absolute escapes, and symlink escapes throw `PathContainmentError` and abort the run.
- **File filter**: only regular `.md` files are considered; filenames containing path separators are skipped with a warning.
- **Poisoning**: entry content is treated as opaque data — never interpreted as instructions, never interpolated into commands, prompts, or paths.

### R9: Completion Notification

When `memory.consolidation.notify` is true, the run summary SHALL be delivered through the existing notify channel infrastructure when channels are configured; the summary is always logged regardless.

## Scenarios

### S1: Duplicates merged
- **Given** a memory directory with three entries whose bodies normalize identically
- **When** consolidation runs
- **Then** one entry remains (the newest), carrying `consolidatedFrom` with all three source filenames, and the other two files are removed

### S2: Conflict resolved
- **Given** two entries titled "Deploy process" with different bodies
- **When** consolidation runs
- **Then** one entry remains with the newest body and `consolidatedFrom` listing both sources

### S3: Stale entry pruned
- **Given** an entry timestamped 200 days ago and `retentionDays: 90`
- **When** consolidation runs
- **Then** the stale entry is removed and the action is logged as `pruned`

### S4: Protected files untouched
- **Given** `profile.md` and `reflection.md` present with old timestamps
- **When** consolidation runs
- **Then** both files remain byte-identical

### S5: Escape rejected
- **Given** a `contextDir` that resolves outside the base directory
- **When** consolidation runs
- **Then** a `PathContainmentError` is thrown and no files are modified

### S6: Empty memory
- **Given** an empty or missing memory directory
- **When** consolidation runs
- **Then** the run completes with zero counts and no errors

### S7: Idempotent second run
- **Given** a directory already consolidated by a prior run
- **When** consolidation runs again
- **Then** zero entries are merged or pruned

### S8: Scheduled job ensured
- **Given** `memory.consolidation.enabled: true` and an empty schedules directory
- **When** `Cron.sync()` runs
- **Then** a `memory-consolidation-daily` job file exists with the configured cron expression