# Proposal

## Why

`memory/context/` accumulates one markdown file per memory entry indefinitely. Duplicates, contradictory entries, and stale facts crowd out signal in `loadContext()` (`src/memory/context.js`), and nothing in the codebase merges or deduplicates — `src/memory/gc.js` is V8 heap collection and `src/memory/retention.js` only deletes by age. A background consolidation pass (the "dreaming pattern") keeps the memory store compact and coherent. Closes #2866.

## What Changes

- Add a deterministic consolidation engine `src/memory/consolidation.js` exporting `consolidateMemory()`: reads all memory entries, merges duplicates (identical normalized content), resolves conflicts (same title, different content — newest wins, provenance recorded), prunes stale entries past the retention window, and replaces the old entries with the consolidated set.
- Add a bundled Agent Skill `.skills/memory-consolidation/SKILL.md` defining the consolidation workflow for the agent (read entries → consolidate → report), with prompt-injection and path-containment guardrails.
- Add a default nightly cron job (`memory-consolidation-daily`, `0 3 * * *`) ensured idempotently by `Cron.sync()` in `src/scheduler/cron.js`, mirroring the existing `reflection-daily` pattern; the schedule is configurable.
- Add a `memory.consolidation` config section (`MemoryConsolidationSchema` in `src/config/schemas/memory.js`): `enabled`, `cron`, `retentionDays`, `notify` — wired through the existing `MemorySchema` → `ConfigSchema` → `src/config/loader.js` chain.
- Log every consolidation action (merged, pruned, promoted) and a per-run summary through the structured logger (`src/shared/logger.js`); no `console.log`.

## Capabilities

### New Capabilities
- `memory-consolidation`: Background consolidation of the memory context store — duplicate merging, conflict resolution, retention pruning, audit logging, scheduled triggering, and security containment.

### Modified Capabilities

(none)

## Impact

- **New**: `src/memory/consolidation.js`, `.skills/memory-consolidation/SKILL.md`, `tests/unit/memory/consolidation.test.js`, `tests/integration/consolidation.test.js`, `tests/unit/config/schemas/consolidation.test.js`
- **Modified**: `src/config/schemas/memory.js`, `src/config/schemas/index.js`, `config.yaml`, `src/scheduler/cron.js` (generalize default-job ensuring)
- **Dependencies**: none new — js-yaml, node:fs/promises, and existing memory/scheduler/config modules cover everything

## Non-goals

- LLM-based semantic deduplication or summarization of memory content (deterministic heuristics only — YAGNI)
- Consolidating sessions, checkpoints, or any directory other than the memory context directory
- New notification transports (reuse the existing `notify` tool channels when configured)
- Changing crontab block mechanics or the cronJob tool's validation rules