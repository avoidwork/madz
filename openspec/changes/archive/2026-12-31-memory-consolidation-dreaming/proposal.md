# Proposal

## Why

Over time, `memory/context/` accumulates redundant, contradictory, and stale entries. Without consolidation, the agent's context grows with noise — degrading response quality and wasting tokens. Deep Agents describes a "dreaming" pattern: a background agent that consolidates memory files on a schedule, producing cleaner, denser context. The existing memory module (`src/memory/`) and cron infrastructure (`src/scheduler/`) provide every primitive needed; nothing chains them yet.

## What Changes

- Add a deterministic consolidation engine `src/memory/consolidate.js` exporting `consolidateMemory(contextDir, options, cwdParam)`: dedupes identical entries (newest kept), conservatively resolves same-title conflicts (newest kept, conflict recorded), prunes stale entries past a retention window, and promotes recently-refreshed entries via a `consolidated_at` frontmatter field. Returns an audit report and logs every action.
- Add a `consolidation` config section to `MemorySchema` (`src/config/schemas/memory.js`): `enabled` (default `false`), `cron` (default `"0 3 * * *"`), `retentionDays` (default 90), `promotionWindowDays` (default 7).
- Wire a default `memory-consolidation` cron job into `src/scheduler/cron.js`, mirroring the existing `reflection-daily` ensure-job pattern; the job is created disabled until the user opts in via config.
- Add a bundled Agent Skills skill `.skills/memory-consolidation/SKILL.md` that the cron-triggered agent run executes, with guardrails against memory poisoning and out-of-directory deletion.
- Export the engine from `src/memory/index.js`; document the skill in `docs/SKILLS.md`.

## Capabilities

### New Capabilities
- `memory-consolidation`: The background consolidation pass over persistent memory files — duplicate detection, conservative conflict resolution, stale pruning, promotion, path containment, and the audit report.

### Modified Capabilities
<!-- None. The cron job file creation follows the existing crontab-sync behavior; no existing requirement changes. -->

## Impact

- **Code:** `src/memory/consolidate.js` (new), `src/memory/index.js`, `src/config/schemas/memory.js`, `src/scheduler/cron.js`, `.skills/memory-consolidation/SKILL.md` (new), `docs/SKILLS.md`.
- **Tests:** `tests/unit/memory/consolidate.test.js` (new), additions to cron and config schema tests.
- **Dependencies:** none — reuses `reader.js`, `paths.js`, `expireEphemeralMemories.js`, `fsUtil.js`, `logger`.
- **Behavior:** opt-in; `consolidation.enabled` defaults to `false`, so existing deployments are unaffected until enabled.

## Non-goals

- LLM-driven semantic merging (the engine is deterministic; semantic merging can layer on later via the report format).
- Changes to the memory read path (`loadContext`), retention, or ephemeral expiry modules.
- New cron infrastructure or packages.
- Consolidation of directories other than the context directory.