# Design

## Context

See `proposal.md` — Why. The constraints that shape this design:

- The chunker is dependency-free by design; it does not currently load the model or tokenizer.
- `@xenova/transformers` 2.17.2 exposes `AutoTokenizer`, verified available, and the feature-extraction pipeline truncates silently at `model_max_length` (512).
- The WASM path only works at `numThreads = 1` on this runtime; 2, 4, and 8 all fail with `ERR_WORKER_PATH`.
- Piscina 5.4.0 has no progress callback of any kind — verified across README, CHANGELOG, src, dist, and all type definitions.
- The shipped Docker image is `node:26-slim` (Debian/glibc), so the WASM redirect is never needed in the supported deployment.
- `configHash` gates incremental indexing; anything that changes what gets embedded must invalidate it.

## Goals / Non-Goals

**Goals:**
- Make the index semantically correct: no chunk exceeds the model limit, and the overlap contributes to both vectors.
- Make indexing fast enough that a rebuild is tolerable, without redesigning the write path.
- Make progress and coverage gaps observable through mechanisms the existing pool supports.
- Keep the musl fallback intact so Alpine keeps working.

**Non-Goals:**
- Parallelizing embedding *within* a single project (the two-stage pipeline). Out of scope; no prototype exists.
- Raising `numThreads` on the WASM path. Verified broken.
- Changing the embedding model or the OpenAI fallback semantics.

## Decisions

### 1. Token-aware chunking with a real tokenizer, not a character heuristic

**Decision:** Load `AutoTokenizer` for `Xenova/all-MiniLM-L6-v2` in the chunker and split at a token target of 384, mapping token offsets back to line numbers.

**Alternative considered:** a whitespace/punctuation-aware character estimate. Rejected — the estimate would need a safety factor that wastes budget, and the failure mode (under-estimating) is exactly the silent truncation this change exists to eliminate. The tokenizer is already a dependency and the model is loaded during indexing anyway.

**Alternative considered:** keep line-based chunking with a smaller `chunkSize`. Rejected — it does not fix the overlap problem, and the tokens-per-line ratio varies by language, so no single line count is safe across corpora.

**Consequence:** the chunker now depends on the model being loadable. If the tokenizer fails to load, chunking must fail loudly rather than fall back to line-based splitting — a silent fallback would reintroduce truncation.

### 2. Overlap moves to the front of the window

**Decision:** the overlap region is the *tail* of the previous chunk but is positioned so it falls inside the embedded window of the next chunk.

**Rationale:** measured on this codebase, the cut falls at line 42 of a 96-line chunk while the overlap occupies lines 81–96 — the overlap is entirely outside the window and buys nothing. With a 384-token target and a 32-token overlap, the overlap fits inside the window by construction.

### 3. Backend selection by libc detection, with the native load as the primary probe

**Decision:** probe `process.report.getReport().header.glibcVersionRuntime`. When defined, use the native binding. When undefined (musl), or when the native load throws, redirect to WASM and log once.

**Alternative considered:** try native first, catch, and fall back unconditionally. Rejected as the *sole* mechanism — on musl the native binding can crash the process with `ERR_DLOPEN_FAILED` rather than throw, which a try/catch cannot survive. The libc probe is what makes the Alpine case safe; the catch handles the unexpected.

**Constraint carried forward:** `numThreads` stays at 1 on the WASM path. This is documented in the spec delta so a future reader does not "optimize" it and break indexing.

### 4. Progress via per-file pool tasks

**Decision:** dispatch indexing work as per-file (or small batch) pool tasks; task completion is the progress signal.

**Alternative considered:** a side channel — the worker writes progress to a file or SQLite row that the main thread polls. Rejected — it adds state, a polling loop, and a cleanup path for something the pool already gives us for free.

**Alternative considered:** Piscina's `progress` callback. Rejected — it does not exist. This is the single most important constraint in the design; an implementer who assumes it will stall.

**Trade-off:** per-file tasks mean more pool round-trips. Acceptable — the dominant cost is embedding, not dispatch, and the per-`dbPath` serialization inside the worker still protects the store.

### 5. Model identity in the cache key, sourced from the embedder

**Decision:** `createEmbedder` exposes `modelId` and `dim`; `configHash` includes both. `EMBEDDING_DIM` collapses to the embedder's export, imported by the store.

**Rationale:** the current hash uses only the provider label (`"local"` / `"openai"`), so a same-dimension model swap silently mixes vector spaces. Sourcing the identity from the embedder keeps one definition and makes the cache key track reality rather than config.

### 6. Dot-directory traversal governed by exclude patterns only

**Decision:** remove the blanket `startsWith(".")` skip; extend `DEFAULT_EXCLUDE` with `.venv/**`, `.cache/**`, `.next/**`, `.turbo/**`.

**Rationale:** the skip runs before patterns are consulted, so it overrides configuration. The directories it was meant to protect are already covered by exclude patterns and `isSecretFile`. Reporting a skipped-by-exclusion count makes any resulting gap visible.

### 7. Single PR, single reindex

**Decision:** land the chunking, cache-key, and empty-chunk changes together.

**Rationale:** all three change what gets embedded. Shipping them separately would force two full rebuilds. The remaining fixes are independent but small enough to ride along.

## Architecture

```mermaid
graph TD
    IDX["indexCode tool"] -->|"Promise.all over projects"| POOL["Piscina pool"]
    POOL -->|"per-file tasks"| WK["indexerWorker"]
    WK -->|"serialized per dbPath"| IND["reindex()"]

    IND --> HASH["configHash<br/>+ modelId + dim"]
    IND --> CHK["chunker"]
    CHK -->|"AutoTokenizer<br/>384-token target"| TOK["tokenizer"]
    CHK -->|"front-of-window overlap"| CHK_OUT["chunks"]
    IND -->|"skippedByExclude"| OBS["observability"]

    IND --> EMB["embedder"]
    EMB -->|"glibc: native"| NAT["onnxruntime-node"]
    EMB -->|"musl or load failure: WASM, numThreads=1"| WASM["onnxruntime-web"]

    IND --> STO["store"]
    STO -->|"RRF score on hybrid rows"| SRCH["searchCode"]
    SRCH -->|"hybrid=score, vector=distance,<br/>fulltext=rank"| OUT["results"]

    classDef core fill:#42a5f5,color:#fff,stroke:#1565c0
    classDef util fill:#66bb6a,color:#fff,stroke:#2e7d32
    classDef store fill:#ab47bc,color:#fff,stroke:#6a1b9a
    classDef tool fill:#7e57c2,color:#fff,stroke:#4527a0

    class IDX,SRCH tool
    class WK,IND,CHK,EMB core
    class TOK,CHK_OUT,OBS util
    class NAT,WASM,STO store
```

## Risks / Trade-offs

- **[Tokenizer load failure breaks chunking]** → Fail loudly with a clear error. A silent fallback to line-based chunking would reintroduce truncation, which is the defect being fixed.
- **[Full reindex on deploy]** → Unavoidable; existing vectors were built from truncated content. Mitigated by landing the native-backend fix in the same release so the rebuild is materially cheaper.
- **[musl detection untested on Alpine]** → The libc probe is documented Node behaviour and verified on glibc (returns `2.41`). The native-load catch remains as a second line of defence, so an incorrect probe degrades to WASM rather than failing.
- **[Per-file pool tasks add dispatch overhead]** → Acceptable; embedding dominates. If it proves measurable, batching per-file tasks is a local change.
- **[Removing the dot-skip indexes unexpected files]** → Mitigated by the extended `DEFAULT_EXCLUDE` and by reporting the skipped count, so an operator can see what entered the index.
- **[Score semantics change is user-visible]** → Callers sorting on `score` in hybrid mode will see different values. This is the fix, not a regression — the previous values were not comparable — but the tool description must state the direction per mode.

## Migration Plan

1. Land all changes on one branch; the configHash change invalidates existing indexes automatically.
2. On next `indexCode` run, every file is re-indexed. No manual step required.
3. Rollback: revert the commit. The previous indexes remain on disk but will be stale relative to the reverted code's expectations; a `force: true` reindex restores them.

## Open Questions

- Whether `all-MiniLM-L6-v2` is the right model for code retrieval at all. Deferrable — it does not change the specs, the approach, or the task breakdown, and swapping the model is explicitly out of scope.