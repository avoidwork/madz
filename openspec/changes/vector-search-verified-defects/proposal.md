# Proposal

## Why

The vector search subsystem silently degrades its own index. The chunker emits chunks that exceed the embedding model's 512-token context window, so the tail of every large chunk is discarded before embedding — measured at `cos(full, head-only) = 1.000` versus `cos(full, tail-only) = 0.196`. The embedder is simultaneously forced onto a single-threaded WASM backend that measures 7.3x slower than the native backend available on glibc hosts. Issue #2350 lists 9 defects, each independently reproduced against this codebase.

## What Changes

- **Token-aware chunking** sized to the model's limit (~384 target vs 512); oversized chunks are split, never truncated; overlap moves inside the embedded window; `lineStart`/`lineEnd` stay accurate. **BREAKING** for existing indexes: forces a full reindex.
- **Native ONNX backend on glibc hosts.** The WASM redirect becomes a musl-only fallback that logs once. `numThreads` stays at 1 on the WASM path — values above 1 fail with `ERR_WORKER_PATH` on this runtime and must not be raised.
- **Embedder exposes `modelId` and `dim`**; `configHash` includes them so a model swap forces reindex; `EMBEDDING_DIM` defined once.
- **Dot-directories indexed** — blanket dot-skip removed from `scanFiles`; `DEFAULT_EXCLUDE` extended; the indexer reports files skipped by exclusion.
- **Hybrid search returns the RRF score**; `formatResults` maps hybrid→score, vector→distance, fulltext→rank; the tool description documents score direction per mode.
- **Progress reporting** via per-file pool tasks (Piscina has no progress callback); the result gains elapsed time and the full `removed` breakdown; independent projects index concurrently.
- **Empty and whitespace-only chunks skipped** before embedding.
- **Dead `insertFtsChunks` removed** from the vector store.
- **`docs/VECTOR_SEARCH.md` updated** to match.

## Capabilities

### New Capabilities

- `vector-index-observability`: progress reporting during indexing, elapsed-time and skip/error/removed breakdown in results, and observability of exclusion-driven coverage gaps.

### Modified Capabilities

- `code-chunking`: token-aware sizing within the model limit, front-of-window overlap, empty-chunk skipping.
- `embedding`: native backend on glibc with WASM musl-only fallback; embedder exposes model identity and dimension.
- `local-embeddings`: WASM redirect applies only on musl or native-load failure; `numThreads` remains 1.
- `indexing`: dot-directories indexed per exclude patterns; `configHash` includes model identity.
- `code-search`: hybrid mode returns the RRF score; score semantics documented per mode.
- `vector-store`: hybrid rows carry the fused RRF score; `insertFtsChunks` removed; `EMBEDDING_DIM` sourced from the embedder.
- `piscina-worker-indexing`: concurrent multi-project indexing; progress via per-file tasks; result shape gains elapsed and breakdown fields.

## Impact

- **Code:** `src/vector/chunker.js`, `embedder.js`, `indexer.js`, `store.js`, `fileFilters.js`, `indexerWorker.js`; `src/tools/code/indexCode.js`, `searchCode.js`.
- **Tests:** `tests/unit/vector/*`, `tests/unit/tools/code*.test.js`.
- **Docs:** `docs/VECTOR_SEARCH.md`.
- **Operational:** existing vector indexes are invalidated (configHash changes) and rebuild on the next index run. No new dependencies.

## Non-goals

- Full two-stage parallel embed/write pipeline redesign.
- Raising `numThreads` on the WASM path — verified broken on this runtime.
- Evaluating or swapping the embedding model itself.
- Changing the OpenAI fallback path behavior.