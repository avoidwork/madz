# Tasks

## 1. Embedder backend selection and model identity

- [x] 1.1 Add `isMusl()` to `src/vector/embedder.js` using `process.report.getReport().header.glibcVersionRuntime`, and gate `redirectOnnxRuntime()` plus the WASM env config behind it; verify with a unit test stubbing the report with and without `glibcVersionRuntime`
- [x] 1.2 Wrap the native pipeline load so a throw falls back to the WASM path and logs once (not per batch); verify with a test forcing a native-load failure and asserting WASM is used and the log fires a single time
- [x] 1.3 Keep `numThreads = 1` on the WASM path and add a comment recording why (values above 1 fail with `ERR_WORKER_PATH`); verify the comment is present and the WASM path still initializes in a test
- [x] 1.4 Export `MODEL_ID` and `EMBEDDING_DIM` from `src/vector/embedder.js` and have `createEmbedder` return `modelId` and `dim`; verify with a unit test asserting both values on a created embedder
- [x] 1.5 Import `EMBEDDING_DIM` in `src/vector/store.js` and delete the duplicate literal; verify `grep -c "EMBEDDING_DIM = " src/vector/` returns one definition and existing store tests pass

## 2. Token-aware chunking

- [x] 2.1 Load `AutoTokenizer` for the configured model in `src/vector/chunker.js` and split by token count at a 384-token target, mapping token offsets back to `lineStart`/`lineEnd`; verify with a test that a long-line fixture produces chunks all at or below the limit
- [x] 2.2 Make chunking fail loudly when the tokenizer cannot load, with no fallback to line-based splitting; verify with a test stubbing a tokenizer load failure and asserting a clear error is thrown
- [x] 2.3 Position the overlap so it falls inside the embedded window; verify with a test asserting the overlap text is within the token window of both adjacent chunks
- [x] 2.4 Skip chunks whose content is empty after trimming in both push paths; verify with tests that `chunkContent('a.rs', '\n')` and `chunkContent('a.rs', '   \n  \n')` both return `[]`, and that `chunkContent('a.rs', '')` still returns `[]`
- [x] 2.5 Verify `lineStart`/`lineEnd` round-trip: for every chunk in a multi-chunk fixture, the selected source lines equal the embedded text; add as a test in `tests/unit/vector/chunker.test.js`

## 3. Cache key and dot-directory indexing

- [x] 3.1 Include `modelId` and `dim` from the embedder in the `configHash` in `src/vector/indexer.js`; verify with a test that two `reindex` calls with different `modelId` values cause the second to reindex every file
- [x] 3.2 Remove the blanket `entry.name.startsWith(".")` skip from `scanFiles` in `src/vector/indexer.js`; verify with a fixture test that `.github/instructions/a.md` is indexed while `.git/config` is not
- [x] 3.3 Extend `DEFAULT_EXCLUDE` in `src/vector/fileFilters.js` with `.venv/**`, `.cache/**`, `.next/**`, `.turbo/**`; verify with a test that those directories are excluded and existing exclude tests pass
- [x] 3.4 Count and return files skipped by exclusion from `reindex`; verify with a test asserting the count on a fixture with excluded paths

## 4. Hybrid score and store cleanup

- [x] 4.1 Attach the RRF `score` to each row returned by `hybridSearch` in `src/vector/store.js`; verify with a test that hybrid rows carry `score` and are monotonically non-increasing
- [x] 4.2 Update `formatResults` in `src/tools/code/searchCode.js` to map hybrid→`score`, vector→`distance`, fulltext→`rank`; verify with tests asserting each mode's score source and that a row matched by both retrievals outscores one matched by one
- [x] 4.3 Document score direction per mode in the `CodeSearchSchema` mode description; verify the description text states higher-is-better for RRF and lower-is-better for distance and rank
- [x] 4.4 Delete `insertFtsChunks` from `src/vector/store.js` (definition, JSDoc, export, type annotation) and update `tests/unit/vector/store.test.js:25` to assert its absence; verify FTS search tests still pass

## 5. Concurrency, progress, and result breakdown

- [x] 5.1 Index multiple projects concurrently in `indexCodeImpl` via `Promise.all`, preserving per-project error isolation; verify with a test that two projects both complete and that one failing does not block the other
- [x] 5.2 Surface indexing progress through per-file pool tasks — no Piscina progress callback; verify with a test that progress is reported during a multi-file index and stays quiet for a small one
- [x] 5.3 Return `removed` and elapsed time from `indexCodeImpl` instead of dropping them; verify with a test asserting the per-project result carries indexed, skipped, errors, removed, and elapsed

## 6. Documentation

- [x] 6.1 Update `docs/VECTOR_SEARCH.md` to reflect token-aware chunking, native/WASM backend selection, model identity in the config hash, dot-directory indexing, score semantics per mode, and progress reporting; verify each updated section matches the implemented behaviour
- [x] 6.2 Reference `docs/VECTOR_SEARCH.md` from the `code` tool description; verify the reference is present in the tool schema

## 7. Integration verification

- [x] 7.1 Run `npm run test`, `npm run lint`, and `npm run coverage`; verify all pass and coverage is maintained
- [x] 7.2 Verify the application starts with `npm start` under a timeout and does not crash

## Workflow follow-up

- Commit spec files and implementation via the `commit-push` skill; do not perform git operations inline.
- Archive the OpenSpec change and push the archive.
- Update the PR title and description via the `update-pr` skill.
- Post the audit results as a PR comment and comment on issue #2350.
- Do NOT enable auto-merge on the PR.