# Proposal

## Why

Memory grows monotonically — every session adds entries, nothing removes them. Over weeks the store fills with duplicates, contradictions, and stale ephemeral notes. A contradictory pair forces the agent to guess; a stale entry causes it to act on corrected facts. The memory degrades into noise exactly as it accumulates value.

## What Changes

- Add a `memory.consolidation` configuration section (enabled, cron, retentionDays, promotionWindowDays)
- Create a new `src/memory/consolidation.js` module implementing three operations: dedupe, prune, promote
- Register a cron-scheduled job that invokes the consolidation pass when enabled
- Add unit tests covering all operations and edge cases

## Non-goals

- Consolidation on every write (expensive, non-deterministic)
- Manual operator-driven hygiene (operators don't run it manually)
- Cross-session contradiction resolution (out of scope for this pass)

## Capabilities

### New Capabilities
- `memory-consolidation`: Background scheduled pass that deduplicates equivalent memory entries, prunes stale ephemeral memories past a retention window, and promotes repeatedly-confirmed ephemeral entries to durable status

### Modified Capabilities
<!-- None — this is additive -->

## Impact

- **New file:** `src/memory/consolidation.js`
- **Modified:** `src/config/schemas/memory.js` (add ConsolidationSchema)
- **Modified:** `src/memory/index.js` (export consolidation)
- **Modified:** `src/scheduler/cron.js` (register job when enabled)
- **New test:** `tests/unit/memory/consolidation.test.js`
- **Dependencies:** None (uses existing node:fs, js-yaml, zod)