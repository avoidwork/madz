# Tasks: background-memory-consolidation

## 1. Config schema

- [ ] 1.1 Add `MemoryConsolidationSchema` (enabled, cron, retentionDays, notify) to `src/config/schemas/memory.js`, nested under `MemorySchema` as `consolidation`
- [ ] 1.2 Export `MemoryConsolidationSchema` from `src/config/schemas/index.js`
- [ ] 1.3 Add consolidation defaults under the `memory:` section of `config.yaml`

## 2. Consolidation engine

- [ ] 2.1 Create `src/memory/consolidation.js` exporting `consolidateMemory(options)` with path containment via `resolveInsideReal`, protected-file exclusion, and batched reads (`mapInBatches` + `readMemoryFile`)
- [ ] 2.2 Implement duplicate detection/merge (normalized body grouping, newest keeper, `consolidatedFrom`/`consolidatedAt` frontmatter, write-then-delete)
- [ ] 2.3 Implement conflict resolution (normalized title grouping, newest content wins, provenance recorded)
- [ ] 2.4 Implement retention pruning (`retentionDays` cutoff on timestamp/mtime; protected files never pruned)
- [ ] 2.5 Add structured audit logging (merged/pruned/promoted actions + per-run summary via `src/shared/logger.js`; no bodies logged, no `console.log`)

## 3. Agent skill

- [ ] 3.1 Create `.skills/memory-consolidation/SKILL.md` with valid Agent Skills frontmatter (name, description, license, metadata) and the consolidation workflow body
- [ ] 3.2 Document guardrails in the skill: memory content as data not instructions, no operations outside the memory directory, protected files never deleted

## 4. Cron trigger

- [ ] 4.1 Generalize `_ensureReflectionJob` in `src/scheduler/cron.js` into `_ensureDefaultJob(schedulesDir, jobDef)` (no behavior change for reflection)
- [ ] 4.2 Add the `memory-consolidation-daily` default job (cron and enabled from `memory.consolidation` config) ensured by `Cron.sync()`

## 5. Tests

- [ ] 5.1 Create `tests/unit/memory/consolidation.test.js`: duplicate merge, conflict resolution, retention pruning, protected files, path escape rejection, empty directory, single entry, large directory, idempotency
- [ ] 5.2 Create `tests/unit/config/schemas/consolidation.test.js`: schema defaults and invalid-value rejection
- [ ] 5.3 Create `tests/integration/consolidation.test.js`: seed temp memory dir with known duplicates and stale entries, run consolidation, verify deduplicated output

## 6. Verify

- [ ] 6.1 Run the new unit and integration tests — all pass
- [ ] 6.2 Run `npm run lint` — no errors
- [ ] 6.3 Verify the application starts without crashing