# Design

## Context

See proposal.md - Why. This is a docs-only reconciliation. The 8 findings are stale or contradictory statements in `docs/` that must be updated to match the source code in `src/`, per the convention in `docs/README.md`. No source code changes are made.

## Goals / Non-Goals

**Goals:**
- Update the stale document(s) for each of the 8 findings so all docs agree with each other and with the source.
- Preserve the 10 documents already verified as internally consistent.

**Non-Goals:**
- No source code changes. The code in `src/` is the source of truth and is not modified.
- No new tests.
- No spec-level behavior changes (`skip_specs: true`).

## Decisions

- **Resolution direction:** For each conflict, the stale document is updated to match the source, never the reverse. This follows the project convention that the code is the source of truth.
- **Finding 1 (LLM cache):** `OVERVIEW.md` is authoritative (no `src/cache/`, no `*cache*` in `src/`). `FEATURES.md` §LLM Response Caching is removed/rewritten to state there is no cache. Alternative considered: keeping the cache section and updating it — rejected because the feature does not exist in source.
- **Finding 2 (vector chunking):** `VECTOR_SEARCH.md` is authoritative (`src/vector/chunker.js`/`indexer.js` use `tokenBudget`/`tokenOverlap`). `FEATURES.md`, `CONFIGURATION.md`, `DOCKER.md` stale `chunkSize`/`chunkOverlap` and `VECTOR_PROJECTS_<NAME>_CHUNK_SIZE`/`CHUNK_OVERLAP` references are corrected.
- **Finding 3 (vector tool naming):** `src/tools/code/code.js` unifies both behind an `action` discriminator. `FEATURES.md`, `OVERVIEW.md`, `FLOWS.md` stale `searchCode`/`indexCode` references are corrected to the unified `code` tool.
- **Finding 4 (DROPPED_KEYS):** `src/config/loader.js:18` is authoritative. `OVERVIEW.md`'s extra keys are removed.
- **Finding 5 (TUTORIAL.md legacy config):** `src/config/schemas/` is authoritative. `sandbox.timeout` has no consumer; `sandbox.maxReadSize` default is 1MB; rate limiting uses `requestsPerMinute`/`maxTokensMinute`.
- **Finding 6 (MCP `agents` env var):** `src/config/schemas/mcp.js` defines `agents` as `z.array(z.string())` → indexed env vars. TUTORIAL.md's comma-separated claim is corrected.
- **Finding 7 (THREAT_MODEL.md removed modules):** `src/sandbox/` contains only `notifyChannels.js`, `pathResolver.js`, `urlFilter.js`. Removed module references are removed.
- **Finding 8 (THREAT_MODEL.md §9):** The stray duplicated line is removed.

## Risks / Trade-offs

- [Risk: A doc references a removed section elsewhere] → Mitigation: grep the docs for stale references after each edit.
- [Risk: Incorrect env var derivation] → Mitigation: verify against `src/config/loader.js` `_resolveEnvRecursively` and `DROPPED_KEYS`.
- [Risk: Docs-only change accidentally touches source] → Mitigation: scope all edits to `docs/` only; verify with `git diff --name-only`.
