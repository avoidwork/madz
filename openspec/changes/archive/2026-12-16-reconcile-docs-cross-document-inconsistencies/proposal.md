# Proposal

## Why

The `docs/` directory contains 8 cross-document inconsistencies discovered during a full read of all 18 documentation files. When two documents contradict each other — one describing a feature as live and another stating it was removed — readers cannot trust either. Per the project convention in `docs/README.md`, the code in `src/` is the source of truth and documents should be updated to match.

## What Changes

Reconcile each of the 8 findings by updating the stale document(s) to match the source:

- **Finding 1 (LLM cache):** `OVERVIEW.md` is correct — there is no LLM response cache. `FEATURES.md` §LLM Response Caching is stale and is removed/rewritten to state there is no cache, including its internal "100 entries" vs "500 entries" inconsistency.
- **Finding 2 (vector chunking):** `VECTOR_SEARCH.md` is correct — chunking is token-bounded (`tokenBudget` 384 / `tokenOverlap` 32). `FEATURES.md`, `CONFIGURATION.md`, and `DOCKER.md` stale `chunkSize`/`chunkOverlap` and `VECTOR_PROJECTS_<NAME>_CHUNK_SIZE`/`CHUNK_OVERLAP` references are corrected.
- **Finding 3 (vector tool naming):** The tool is `code` with an `action` discriminator (`search` | `index`). `FEATURES.md`, `OVERVIEW.md`, and `FLOWS.md` stale `searchCode`/`indexCode` references are corrected.
- **Finding 4 (DROPPED_KEYS):** `CONFIGURATION.md`/`FLOWS.md` are correct. `OVERVIEW.md`'s extra `process, calendar, subAgentsTemperature` is removed.
- **Finding 5 (TUTORIAL.md legacy config):** `sandbox.timeout` has no consumer; `sandbox.maxReadSize` default is 1MB; rate limiting uses `requestsPerMinute`/`maxTokensMinute`. TUTORIAL.md is corrected.
- **Finding 6 (MCP `agents` env var):** `MCP_<NAME>_AGENTS` is indexed (`_0`, `_1`, ...). TUTORIAL.md's comma-separated claim is corrected.
- **Finding 7 (THREAT_MODEL.md removed modules):** `runner.js`/`envInjector.js`/`capability.js`/`timeoutHandler.js` were removed. THREAT_MODEL.md §1 and §5 references are removed.
- **Finding 8 (THREAT_MODEL.md §9):** The stray duplicated "CVE affects a dependency." line is removed.

## Capabilities

### New Capabilities

None. This is a docs-only change with no spec-level behavior change.

### Modified Capabilities

None. No spec-level behavior changes; `skip_specs: true` is set in `.openspec.yaml`.

## Non-goals

- No source code changes. The code in `src/` is the source of truth and is not modified.
- No new tests added or modified.
- No changes to the 10 documents already verified as internally consistent.

## Impact

- **Files modified:** `docs/FEATURES.md`, `docs/OVERVIEW.md`, `docs/CONFIGURATION.md`, `docs/DOCKER.md`, `docs/FLOWS.md`, `docs/TUTORIAL.md`, `docs/THREAT_MODEL.md`.
- **Files verified (no change):** `docs/VECTOR_SEARCH.md`.
- **No code, API, dependency, or system changes.**
