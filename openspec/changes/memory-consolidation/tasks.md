# Tasks

## 1. Configuration Schema

- [ ] 1.1 Add ConsolidationSchema to `src/config/schemas/memory.js` with fields: enabled (boolean, default false), cron (string, default "0 3 * * *"), retentionDays (positive int, default 90), promotionWindowDays (positive int, default 7)
- [ ] 1.2 Wire ConsolidationSchema into MemorySchema as `consolidation` field with default values

## 2. Consolidation Module

- [ ] 2.1 Create `src/memory/consolidation.js` with the `consolidate(directory, options)` function that performs dedupe, prune, and promote operations
- [ ] 2.2 Implement dedupe: read all entries, group by trimmed body content, remove older duplicates keeping most recent
- [ ] 2.3 Implement prune: identify ephemeral entries older than retentionDays and remove them
- [ ] 2.4 Implement promote: find ephemeral entries with titles confirmed ≥2 times within promotionWindowDays and rewrite frontmatter to remove ephemeral flag
- [ ] 2.5 Add logging for every mutation (filename + operation type)
- [ ] 2.6 Export consolidate from `src/memory/index.js`

## 3. Scheduler Integration

- [ ] 3.1 Register consolidation cron job in `src/scheduler/cron.js` when `memory.consolidation.enabled` is true

## 4. Tests

- [ ] 4.1 Create `tests/unit/memory/consolidation.test.js` with unit tests for dedupe, prune, promote, empty store, all-unique store, single-confirmation, protected files, and idempotency