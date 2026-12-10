# Tasks

## 1. Native ONNX backend (issue 2)

- [ ] 1.1 Add `isMusl()` detection to `src/vector/embedder.js` and gate `redirectOnnxRuntime()` on it; verify unit tests cover glibc (no redirect) and musl (redirect) with a stubbed process report
- [ ] 1.2 Wrap native backend load in try/catch with WASM fallback and a single log entry; verify a forced native-load failure falls through to WASM without throwing and logs once
- [ ] 1.3 Raise WASM `numThreads` from the pinned 1; verify the pipeline config no longer sets `numThreads = 1`
- [ ] 1.4 Add cross-backend equivalence test: same string embedded on both paths yields cosine similarity > 0.999

## 2. Token-aware chunking (issues 1, 8, 9)

- [ ] 2.1 Replace line-based splitting in `src/vector/chunker.js` with a token-aware split (target 384 tokens, 32-token overlap at the front of the following chunk); verify chunks from a long-line fixture never exceed the token budget when tokenized
- [ ] 2.2 Map token offsets back to `lineStart`/`lineEnd`; verify a round-trip test where selecting those lines yields exactly the embedded text
- [ ] 2.3 Add the post-chunking invariant assertion (throw if any chunk exceeds the model limit); verify a test triggers it on an oversized input
- [ ] 2.4 Strip leading license-header boilerplate before chunking with line accounting preserved; verify a fixture with the real header produces chunks without it, and a long non-license comment is unchanged
- [ ] 2.5 Skip empty/whitespace-only chunks in `chunkContent`; verify `chunkContent('a.rs', '\n')` and whitespace-only input return `[]`

## 3. Model identity (issue 4)

- [ ] 3.1 Expose `modelId` and `dim` from `createEmbedder` and collapse `EMBEDDING_DIM` to a single export consumed by embedder and store; verify no duplicate literal remains
- [ ] 3.2 Include `modelId` and `dim` in `configHash` in `src/vector/indexer.js`; verify two reindex calls with different `modelId` values reindex every file on the second
- [ ] 3.3 Record model identity in a one-row `meta` table in `src/vector/store.js`; verify a store built with model A searched with model B returns a clear mismatch error

## 4. Parallel indexing (issue 3)

- [ ] 4.1 Parallelize embedding work in `src/vector/indexerWorker.js` while keeping per-file write transactions; verify a fixture with N files indexes to the same chunk count and vectors as a serial run
- [ ] 4.2 Index multiple projects concurrently in `src/tools/code/indexCode.js` via `Promise.all`; verify concurrent two-project indexing leaves both databases consistent

## 5. Coverage and search correctness (issues 5, 6)

- [ ] 5.1 Remove the blanket dot-directory skip in `src/vector/indexer.js` and expand `DEFAULT_EXCLUDE`; verify a fixture with `.github/instructions/a.md` and `.git/config` indexes the first and not the second
- [ ] 5.2 Report `skippedByExclude` in the reindex result; verify the count appears in the result object
- [ ] 5.3 Return the fused RRF `score` per row from hybrid search in `src/vector/store.js` and use it in `formatResults` in `src/tools/code/searchCode.js`; verify hybrid scores are monotonically non-increasing and a both-source row outscores a single-source row
- [ ] 5.4 Document score direction per mode in the `code` tool description; verify the description text states it

## 6. Observability and cleanup (issues 7, 10, 11)

- [ ] 6.1 Wire `onProgress` end-to-end (indexer → worker → tool via Piscina progress callback) with interval-based emission (100 files or 10s); verify a spy test shows per-file invocation and interval throttling
- [ ] 6.2 Add `elapsedMs` and `skippedByExclude` to the final index result; verify the tool result includes them
- [ ] 6.3 Delete the dead `insertFtsChunks` export from `src/vector/store.js`; verify existing search tests pass and FTS rows are still written
- [ ] 6.4 Memoize the search embedder keyed by `{model, openaiApiKey}` in `src/tools/code/searchCode.js`; verify repeated searches reuse the embedder and a config change creates a new one

## 7. Documentation (issue 12)

- [ ] 7.1 Write `docs/vector-search.md` covering indexing scope, DB location, chunking/embedding model and token limit, reindex procedure and duration, cache invalidation, search modes and score semantics, known limits; verify it matches the shipped code
- [ ] 7.2 Link `docs/vector-search.md` from the `code` tool description; verify the link is present

## 8. Integration verification

- [ ] 8.1 Run `npm run test`, `npm run lint`, and `npm run coverage`; verify all pass with coverage maintained