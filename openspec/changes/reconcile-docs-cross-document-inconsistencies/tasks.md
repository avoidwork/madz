# Tasks

## 1. Reconcile LLM response cache (Finding 1)

- [x] 1.1 Update `docs/FEATURES.md` §LLM Response Caching to state there is no LLM response cache, removing the stale "100 entries"/"500 entries" inconsistency. Verify by grepping `docs/FEATURES.md` for the removed cache claims.
- [x] 1.2 Confirm `docs/OVERVIEW.md` §Cache correctly states there is no LLM response cache. Verify by grepping `docs/OVERVIEW.md` for the cache statement.

## 2. Reconcile vector chunking (Finding 2)

- [x] 2.1 Update `docs/FEATURES.md` to describe token-bounded chunking (`tokenBudget`/`tokenOverlap`) instead of `chunkSize`/`chunkOverlap` line blocks. Verify by grepping `docs/FEATURES.md` for `chunkSize`/`chunkOverlap`.
- [x] 2.2 Update `docs/CONFIGURATION.md` to describe token-bounded chunking instead of `chunkSize`/`chunkOverlap`. Verify by grepping `docs/CONFIGURATION.md` for `chunkSize`/`chunkOverlap`.
- [x] 2.3 Update `docs/DOCKER.md` to remove/correct the stale `VECTOR_PROJECTS_<NAME>_CHUNK_SIZE`/`CHUNK_OVERLAP` env vars. Verify by grepping `docs/DOCKER.md` for `CHUNK_SIZE`/`CHUNK_OVERLAP`.
- [x] 2.4 Confirm `docs/VECTOR_SEARCH.md` correctly documents token-bounded chunking. Verify by grepping `docs/VECTOR_SEARCH.md` for `tokenBudget`/`tokenOverlap`.

## 3. Reconcile vector tool naming (Finding 3)

- [x] 3.1 Update `docs/FEATURES.md` to reference the unified `code` tool with an `action` discriminator instead of separate `searchCode`/`indexCode`. Verify by grepping `docs/FEATURES.md` for `searchCode`/`indexCode`.
- [x] 3.2 Update `docs/OVERVIEW.md` to reference the unified `code` tool instead of separate `searchCode`/`indexCode`. Verify by grepping `docs/OVERVIEW.md` for `searchCode`/`indexCode`.
- [x] 3.3 Update `docs/FLOWS.md` to reference the unified `code` tool instead of separate `searchCode`/`indexCode`. Verify by grepping `docs/FLOWS.md` for `searchCode`/`indexCode`.

## 4. Reconcile DROPPED_KEYS list (Finding 4)

- [x] 4.1 Update `docs/OVERVIEW.md` to remove the stale `process, calendar, subAgentsTemperature` from the DROPPED_KEYS list. Verify by grepping `docs/OVERVIEW.md` for `subAgentsTemperature`.
- [x] 4.2 Confirm `docs/CONFIGURATION.md` and `docs/FLOWS.md` list the correct DROPPED_KEYS (`providers, credentials, ratelimit, timeout, search, sql, nosql`). Verify by grepping both files.

## 5. Reconcile TUTORIAL.md legacy config keys (Finding 5)

- [x] 5.1 Update `docs/TUTORIAL.md` to remove the stale `sandbox.timeout` config key (no consumer). Verify by grepping `docs/TUTORIAL.md` for `sandbox.timeout`.
- [x] 5.2 Update `docs/TUTORIAL.md` to correct `sandbox.maxReadSize` default (1MB, not 10mb). Verify by grepping `docs/TUTORIAL.md` for `maxReadSize`.
- [x] 5.3 Update `docs/TUTORIAL.md` to use `requestsPerMinute`/`maxTokensMinute` for rate limiting instead of `providers.openai.rateLimit.requestsPerMinute` → `OPENAI_REQUESTS_PER_MINUTE` (120). Verify by grepping `docs/TUTORIAL.md` for `OPENAI_REQUESTS_PER_MINUTE`.

## 6. Reconcile MCP `agents` env var (Finding 6)

- [x] 6.1 Update `docs/TUTORIAL.md` to document indexed `MCP_<NAME>_AGENTS_N` env vars instead of comma-separated. Verify by grepping `docs/TUTORIAL.md` for `MCP_<NAME>_AGENTS`.

## 7. Reconcile THREAT_MODEL.md removed sandbox modules (Finding 7)

- [x] 7.1 Update `docs/THREAT_MODEL.md` §1 and §5 to remove references to removed sandbox modules (`runner.js`/`envInjector.js`/`capability.js`/`timeoutHandler.js`). Verify by grepping `docs/THREAT_MODEL.md` for the removed module names.

## 8. Fix THREAT_MODEL.md §9 duplicate line (Finding 8)

- [x] 8.1 Remove the stray duplicated "CVE affects a dependency." line in `docs/THREAT_MODEL.md` §9. Verify by grepping `docs/THREAT_MODEL.md` for the duplicate line.

## 9. Verification

- [x] 9.1 Verify all 8 findings are reconciled by grepping the docs for stale references and confirming no source files were modified (`git diff --name-only` shows only `docs/` and `openspec/` changes).
