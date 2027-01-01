# Design

## Context

See proposal.md — Why. The memory module (`src/memory/`) already provides frontmatter parsing (`reader.js`), path containment (`paths.js`), ephemeral classification (`expireEphemeralMemories.js`), atomic writes and batched IO (`fsUtil.js`), and age-based cleanup (`retention.js`). The scheduler (`src/scheduler/cron.js`) already ensures a default `reflection-daily` job file on sync and excludes `enabled: false` jobs from the crontab. This change chains those primitives into a scheduled consolidation pass.

## Goals / Non-Goals

**Goals:**
- A deterministic, unit-testable consolidation pass with no LLM dependency.
- Zero behavior change for deployments that do not opt in.
- Full auditability: every action logged and reported.

**Non-Goals:**
- Semantic (LLM) merging, cross-directory consolidation, changes to the read path or retention/expiry modules, new packages.

## Decisions

### 1. Deterministic engine, not an LLM agent loop
`consolidateMemory()` is pure code operating on parsed files. Rationale: testable, cheap, safe to run unattended nightly, and immune to prompt injection during the pass itself. Alternative considered: an LLM-driven merge agent — rejected for cost, nondeterminism, and poisoning risk; the report format leaves room for a semantic layer later.

### 2. Normalized-body duplicate detection
Duplicates are entries whose bodies match after trimming, whitespace collapsing, and lowercasing. Rationale: catches copy-paste drift without embeddings or fuzzy matching. Newest wins by frontmatter `timestamp` (Date or ISO string), falling back to file mtime when the timestamp is missing or invalid.

### 3. Conservative conflict resolution
Same title + different body → newest kept, older pruned, both recorded in `report.conflicts`. Rationale: silently blending contradictory facts corrupts memory; recording the conflict preserves auditability and leaves room for future review tooling.

### 4. Promotion via `consolidated_at` frontmatter
Entries updated within `promotionWindowDays` get `consolidated_at` refreshed (written atomically via `writeFileAtomic`, preserving existing frontmatter keys). Rationale: a non-reserved frontmatter key (writer reserves only `title`/`timestamp`) that surfaces recency without renaming files. Alternative: touching mtime — rejected because mtime is also the retention signal; conflating them would make promotion defeat pruning.

### 5. Reuse of existing safety primitives
Directory resolution through `resolveContextDir`/`resolveInsideReal` (symlink-safe containment), protected-file set (`profile.md`, `reflection.md`), ephemeral skip via `isEphemeralFile`, batched IO via `mapInBatches`, ENOENT-tolerant unlink. Rationale: the security posture matches the rest of the memory module; no new containment logic to get wrong.

### 6. Cron wiring mirrors `reflection-daily`
Generalize `_ensureReflectionJob` into `_ensureDefaultJob(jobDef, schedulesDir)` and register a `memory-consolidation` job definition whose `cron`/`enabled` come from `config.memory.consolidation`. The job file is always created (idempotent), but with `enabled: false` by default so `sync` excludes it. Rationale: identical semantics to the existing reflection job; users disable by deleting or setting `enabled: false`, enable via config. Alternative: create the job only when enabled — rejected because it would make the feature invisible in the schedules directory and inconsistent with reflection.

### 7. Skill is a thin orchestrator
`.skills/memory-consolidation/SKILL.md` instructs the cron-triggered agent run to invoke the engine (documented node one-liner against `src/memory/consolidate.js`), review the report, and obey guardrails (no content interpretation, no out-of-directory deletion). Rationale: the deterministic engine does the work; the skill adds the agent-facing entry point the cron command (`Run the memory-consolidation skill`) needs.

## Risks / Trade-offs

- [Heuristic dedupe misses semantic duplicates] → Acceptable for v1; the report's structure supports a future semantic layer.
- [Newest-wins conflict resolution could drop an older but correct entry] → The conflict is recorded in the report and logs; conservative by design, never silent.
- [Concurrent writes during a run] → Atomic writes + ENOENT-tolerant unlink; worst case a file written mid-run is skipped or re-processed next run.
- [Generalizing `_ensureReflectionJob` could regress reflection behavior] → Existing cron tests must pass unchanged; the helper keeps byte-identical output for the reflection job.
- [Memory poisoning via crafted entries] → Content is never interpreted; the engine applies fixed rules only, and the skill guardrails forbid acting on entry text.

## Migration Plan

Additive only. Deploy, then opt in per deployment via `memory.consolidation.enabled: true`. Rollback: set `enabled: false` and remove the schedules file; no data migration involved.