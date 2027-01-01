# Design

## Context

The memory system (`src/memory/`) stores entries as markdown files with YAML frontmatter. Existing cleanup mechanisms are `retention.js` (age-based removal + max-entries cap) and `expireEphemeralMemories.js` (explicit `expiresAt` timestamp expiry). Neither deduplicates, promotes, nor resolves contradictions. The scheduler (`src/scheduler/cron.js`) provides cron-based job registration.

## Goals / Non-Goals

**Goals:**
- Eliminate duplicate entries that waste storage and confuse the agent
- Remove stale ephemeral entries that were never given an explicit expiry
- Promote repeatedly-confirmed ephemeral facts to durable status
- Run automatically on a configurable schedule
- Be idempotent and conservative (never delete ambiguous entries)

**Non-Goals:**
- Real-time deduplication on write
- Cross-session contradiction resolution
- Semantic similarity detection (exact content match only)
- Migration of existing stores

## Decisions

### 1. New module `src/memory/consolidation.js` (not inline in retention.js)

**Rationale:** Single Responsibility. Retention handles age-based cleanup; consolidation handles dedupe/prune/promote. Separate concerns, separate test files.

**Alternative considered:** Adding to retention.js. Rejected — retention.js is already focused on mtime-based removal and max-entries enforcement.

### 2. Content equivalence via trimmed body comparison

**Rationale:** Simple, deterministic, no external dependencies. The body text after frontmatter parsing is the semantic content. Trimming whitespace handles minor formatting differences.

**Alternative considered:** Hash-based comparison (SHA-256 of body). Equivalent in practice but adds complexity without benefit for the expected store size (<1000 entries).

### 3. Promotion via frontmatter rewrite

**Rationale:** Removing `ephemeral: true` from the frontmatter and rewriting the file is the simplest way to promote. The writer already handles atomic writes.

**Alternative considered:** Moving the file to a different directory. Rejected — the directory structure is configured and the file location is part of the entry's identity.

### 4. Batched reads via mapInBatches (concurrency 16)

**Rationale:** Follows the pattern established in `expireEphemeralMemories.js`. Prevents file descriptor exhaustion on large stores.

### 5. Cron integration via existing scheduler infrastructure

**Rationale:** The project already has `src/scheduler/cron.js` with job registration. Adding a consolidation job follows the established pattern.

## Risks / Trade-offs

- **Exact content match only:** Entries with minor wording differences won't be deduped. Acceptable — semantic deduplication requires embeddings and is out of scope.
- **Promotion threshold (≥2):** A low threshold may promote entries that aren't truly "confirmed." Acceptable — the promotion window limits false positives to recent entries.
- **No locking against concurrent writes:** The pass reads all files, then mutates. A write during the pass could create a new duplicate that survives until the next pass. Acceptable — the next scheduled run will catch it.