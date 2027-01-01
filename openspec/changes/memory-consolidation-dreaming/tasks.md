# Tasks

## 1. Configuration schema

- [ ] 1.1 Add a `consolidation` sub-schema to `MemorySchema` in `src/config/schemas/memory.js` with `enabled` (boolean, default `false`), `cron` (string, default `"0 3 * * *"`), `retentionDays` (positive int, default 90), `promotionWindowDays` (positive int, default 7). Verify: `node --test tests/unit/config/` passes and defaults parse via `MemorySchema.parse({})`.

## 2. Consolidation engine

- [x] 2.1 Create `src/memory/consolidate.js` exporting `consolidateMemory(contextDir, options, cwdParam)`: list persistent entries (skip `profile.md`, `reflection.md`, ephemeral), dedupe by normalized body (newest kept), record same-title conflicts (newest kept), prune entries older than `retentionDays`, promote entries updated within `promotionWindowDays` via `consolidated_at` frontmatter, return `{ scanned, merged, pruned, promoted, conflicts }` and log every action with a `[consolidate]` prefix. Verify: `node --test tests/unit/memory/consolidate.test.js` passes.
- [x] 2.2 Write unit + integration tests in `tests/unit/memory/consolidate.test.js` covering: empty directory, single entry, exact duplicates (newest kept), whitespace/case-only duplicates, same-title conflicts recorded, stale pruning respects `retentionDays`, promotion refreshes `consolidated_at`, protected files untouched, ephemeral entries skipped, path escape rejected, unreadable file skipped. Verify: `node --test tests/unit/memory/consolidate.test.js` passes.
- [x] 2.3 Export `consolidateMemory` from `src/memory/index.js`. Verify: `node -e "import('./src/memory/index.js').then(m => console.log(typeof m.consolidateMemory))"` prints `function`.

## 3. Cron job wiring

- [x] 3.1 Generalize `_ensureReflectionJob` in `src/scheduler/cron.js` into an idempotent ensure-default-job helper and register a `memory-consolidation` job definition (cron and enabled from `config.memory.consolidation`, command via `buildSkillCommand("memory-consolidation")`). Verify: existing `node --test tests/unit/scheduler/cron.test.js` passes unchanged, plus new assertions that the consolidation job file is created with correct defaults and honors config overrides.

## 4. Skill and docs

- [x] 4.1 Create `.skills/memory-consolidation/SKILL.md` (Agent Skills spec frontmatter: name `memory-consolidation`, description, BSD 3-Clause license, madz metadata) documenting the workflow: invoke the engine, review the report, guardrails against content interpretation and out-of-directory deletion. Verify: the skills discoverer loads the skill without validation errors (`node --test tests/unit/skills/` passes).
- [x] 4.2 Document the bundled skill in `docs/SKILLS.md`. Verify: the skill appears in the bundled-skills list.

## 5. Integration verification

- [x] 5.1 Run the full touched-file test set (`tests/unit/memory/`, `tests/unit/scheduler/`, `tests/unit/config/`), `npm run lint`, and confirm the application starts (`npm start` with timeout). Verify: all pass.

## Workflow follow-up

- Archive this change after implementation and audit complete.