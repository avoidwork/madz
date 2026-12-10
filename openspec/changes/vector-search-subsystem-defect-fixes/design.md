# Design

## Context

See proposal.md — Why. The vector subsystem lives in `src/vector/` (chunker,
embedder, indexer, indexerWorker, store) and `src/tools/code/` (indexCode,
searchCode). Constraints: SQLite single-writer semantics, Piscina worker pool
(default 24 threads on this host), `@xenova/transformers` with
`Xenova/all-MiniLM-L6-v2` (512-token limit, 384 dims), and an existing mtime
cache keyed by a `configHash`. The audit in issue #2350 provides measured
baselines (3.3–4.0 chunks/sec WASM, 29.35 chunks/sec native, 93.3% of chunks
over the token limit).

## Goals / Non-Goals

**Goals:**
- Fix all 12 defects in one coordinated change with a single forced reindex.
- Preserve the Alpine/musl WASM fix while removing the 9× penalty on glibc.
- Keep per-file write transactions intact while parallelizing embedding.

**Non-Goals:**
- Embedding model evaluation or swap.
- Audio transcription tool changes.
- FTS5 tokenizer or vec0 distance metric changes.

## Decisions

### D1: musl detection via `process.report` (issue 2)
Detect musl with `process.report.getReport().header.glibcVersionRuntime ===
undefined` instead of platform sniffing. Rationale: documented Node behavior,
no external dependency, and it directly answers "can we load a glibc-linked
native binding?" Alternative considered: `os.cpus()` / `process.config`
variables — less direct about the actual loader constraint. Native load is
wrapped in try/catch: failure falls back to WASM with a single log entry.
`numThreads` on the WASM path is raised from 1 to a sane default (no longer
pinned), since the pinning was never justified in code.

### D2: Token-aware chunking with tiktoken (issue 1)
Chunk by tokens using the tokenizer already available in the dependency tree
(`tiktoken` is a project dependency; the transformers tokenizer is also
available). Target 384 tokens with a 32-token overlap placed at the FRONT of
the following chunk so the overlap lands inside the embedded window. Token
offsets map back to line numbers for `lineStart`/`lineEnd`. A post-chunking
assertion tokenizes each chunk and throws if any exceeds the model limit —
silent truncation is the actual defect; sizing is just its cause.
Alternative considered: shrink `chunkSize` to ~40 lines (config-only fix).
Rejected: does not fix the overlap problem and remains line-length dependent.

### D3: License-header strip and empty-chunk skip in the chunker (issues 8, 9)
Both changes live in `chunkContent` so every caller benefits. The license strip
is a regex anchored at file start, applied only when the block matches a
license pattern (copyright/confidentiality markers), with line accounting
preserved. Empty/whitespace-only chunks are dropped and counted as skipped.

### D4: Model identity flows from the embedder (issue 4)
`createEmbedder` exposes `modelId` and `dim`; `configHash` includes both;
`EMBEDDING_DIM` collapses to a single export consumed by embedder and store.
The store writes a one-row `meta` table on init; search compares the query
embedder's `modelId` against it and errors on mismatch. Alternative
considered: hashing only the config label (current behavior) — rejected, it is
the defect.

### D5: Parallel embedding, serialized writes (issue 3)
Two-stage approach inside the worker: read + chunk files, dispatch embedding
batches across embedder threads, write to SQLite from a single thread in file
order with per-file transactions preserved. `indexCodeImpl` indexes multiple
projects concurrently via `Promise.all` (separate databases). Alternative
considered: N workers each owning a file slice with its own SQLite file,
merged at the end — rejected, the merge is the awkward part and risks partial
state.

### D6: Dot-directories via exclude patterns (issue 5)
Remove the blanket `startsWith(".")` skip; expand `DEFAULT_EXCLUDE` to cover
the genuinely unwanted directories. Report `skippedByExclude` in the result so
coverage gaps stay observable.

### D7: RRF score as the hybrid `score` (issue 6)
The store's fusion already computes the RRF score; attach it to each row and
have `formatResults` pass it through. Vector mode keeps distance, fulltext
keeps rank; the tool description documents direction per mode.

### D8: Progress via Piscina's progress callback (issue 7)
Wire `onProgress` through `pool.run`'s progress callback; emit a structured
line every 100 files or 10 seconds (whichever is later) with done/total, rate,
ETA. Final result gains `elapsedMs` and `skippedByExclude`.

### D9: Trivial cleanups (issues 10, 11)
Delete `insertFtsChunks` (zero callers; FTS writes stay inline in `insertOne`).
Memoize the search embedder at module scope keyed by `{model, openaiApiKey}`,
mirroring the existing `embedders` map pattern in `indexerWorker.js`.

### D10: Documentation last (issue 12)
`docs/vector-search.md` is written after behavior changes land so it describes
the shipped behavior, and linked from the `code` tool description.

## Risks / Trade-offs

- [musl detection untested on Alpine] → WASM fallback path is preserved and
  exercised by unit tests with a stubbed process report; native load failure
  also falls back, so a wrong detection degrades to today's behavior, not a
  crash.
- [Tokenizer availability in tests] → use the same tokenizer module the
  chunker imports; tests assert against it directly.
- [Parallel embedding changes vector ordering] → writes remain in file order
  within per-file transactions; chunk counts and vectors are asserted equal to
  a serial run in tests.
- [Full reindex on upgrade] → automatic via configHash; documented in
  `docs/vector-search.md` with expected duration.
- [License-strip regex false positive] → strip only when the block matches a
  license pattern; a test asserts a long non-license comment is untouched.

## Migration Plan

1. Merge; on next `codeIndex` run the configHash mismatch triggers a full
   reindex automatically.
2. Rollback: revert the change; the old configHash matches the pre-upgrade
   index again only if the index is rebuilt — acceptable, reindex is the
   documented recovery path.