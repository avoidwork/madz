# Proposal

## Why

The vector search subsystem has 12 identified defects (issue #2350). The two most
critical: chunks are ~2× the embedding model's 512-token context window, so 93% of
chunk content is silently truncated before embedding, and the embedder is forced
onto a single-threaded WASM backend that is 9× slower than the native backend
available on glibc hosts. Together these produce a semantically degraded index
that takes ~9 hours to build.

## What Changes

- **BREAKING** Chunking becomes token-aware (~384 tokens/chunk) instead of
  line-based (96 lines); existing indexes are invalidated and rebuilt automatically
  via the configHash change.
- Embedder uses the native `onnxruntime-node` backend on glibc hosts; WASM remains
  a fallback (musl hosts, native load failure) with logging and raised thread count.
- Indexing parallelizes embedding work and indexes multiple projects concurrently;
  SQLite writes stay transactional per file.
- `configHash` includes the embedding model id and dimension; model identity is
  recorded in a store `meta` table and verified at search time.
- Dot-directories matching include patterns are indexed; blanket dot-skip removed;
  results report a `skippedByExclude` count.
- Hybrid search returns the RRF score as `score`; score direction documented per mode.
- `onProgress` wired end-to-end with rate/ETA; final result includes elapsed time.
- License-header boilerplate stripped before chunking; empty/whitespace-only chunks
  skipped.
- Dead `insertFtsChunks` export removed; search embedder memoized per
  `{model, openaiApiKey}`.
- New `docs/vector-search.md`; linked from the `code` tool description.

## Capabilities

### New Capabilities

- `vector-index-observability`: Progress reporting during long index runs,
  elapsed-time and skip/error breakdown in results, and documentation of the
  vector subsystem.

### Modified Capabilities

- `code-chunking`: Token-aware chunk sizing within the model's token limit,
  license-header stripping, empty-chunk skipping, overlap inside the embedded window.
- `embedding`: Native ONNX backend on glibc with WASM fallback; embedder exposes
  `modelId` and `dim`.
- `local-embeddings`: WASM redirect applies only on musl (or native load failure),
  not unconditionally; `numThreads` no longer pinned to 1.
- `indexing`: Dot-directories indexed when include patterns match; expanded default
  excludes; `skippedByExclude` count reported.
- `piscinaworkerindexing` → `piscina-worker-indexing`: Concurrent multi-project
  indexing; parallel embedding with serialized writes; progress forwarding.
- `vector-store`: Model identity in `meta` table with search-time verification;
  single `EMBEDDING_DIM` source; dead `insertFtsChunks` removed.
- `code-search`: Hybrid mode returns RRF `score`; embedder memoized across calls.

## Impact

- **Code:** `src/vector/chunker.js`, `src/vector/embedder.js`, `src/vector/indexer.js`,
  `src/vector/indexerWorker.js`, `src/vector/store.js`, `src/tools/code/indexCode.js`,
  `src/tools/code/searchCode.js`
- **Docs:** new `docs/vector-search.md`; `code` tool description
- **Data:** full reindex of every vector project on first run after upgrade
  (configHash change); no manual migration needed
- **Dependencies:** none new — `onnxruntime-node` is already a dependency

## Non-goals

- Evaluating or swapping the embedding model (noted as future work in the issue).
- Changes to the audio transcription tool's WASM handling.
- Any change to the FTS5 tokenizer or the vec0 distance metric.