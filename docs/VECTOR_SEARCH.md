# Vector Search

Semantic code search using local vector embeddings and SQLite-based KNN retrieval. Enables finding code by meaning rather than exact keyword matches — useful for debugging, refactoring, and feature implementation across any project.

## Architecture

```mermaid
graph TD
    IDX["indexCode Tool"] -->|"Piscina worker pool"| WK["indexerWorker.js"]
    WK --> IND["indexer.js<br/>reindex()"]
    CLI["node index.js --index-code"] -.->|"fallback (no worker pool)"| IND

    IND -->|"iterates projects"| CFG["config.yaml<br/>vector.projects"]
    CFG -->|"madz"| MADZ["madz project"]
    MADZ --> CHK["chunker.js"]
    MADZ --> EMB["embedder.js"]
    MADZ --> STO["store.js"]

    CHK -->|"fixed-size blocks + overlap"| CHK_OUT["chunks: filePath, lineStart, lineEnd, content"]
    EMB -->|"transformers.js (local) / OpenAI (fallback)"| EMB_OUT["Float32Array[384]"]
    STO -->|"better-sqlite3 + sqlite-vec"| DB["madz.db"]
    IND -.->|"content hashes + stat snapshots"| DB

    DB -->|"KNN MATCH query"| CST["searchCode Tool"]
    CST -->|"project param"| CFG
    CST -->|"orchestrator"| ORC["Orchestrator"]
    CST -->|"subagents"| SAG["coding, code-review, debug,<br/>security-audit, testing,<br/>performance, documentation,<br/>seoAnalyst, search, research"]

    classDef cli fill:#f9a825,color:#fff,stroke:#e65100
    classDef core fill:#42a5f5,color:#fff,stroke:#1565c0
    classDef util fill:#66bb6a,color:#fff,stroke:#2e7d32
    classDef store fill:#ab47bc,color:#fff,stroke:#6a1b9a
    classDef cache fill:#26a69a,color:#fff,stroke:#00695c
    classDef tool fill:#7e57c2,color:#fff,stroke:#4527a0

    class IDX,CST,ORC,SAG tool
    class WK,IND,CHK,EMB core
    class CHK_OUT,EMB_OUT util
    class STO,DB,CFG store
    class CLI cli
```

## Modules

### `src/vector/chunker.js`

Splits source files into chunks bounded by a **token** budget, not a line count. Chunking by lines produced chunks roughly twice the embedding model's context window, so the tail of every large chunk was silently truncated before embedding.

- **Default token budget:** 384 tokens (the model's `model_max_length` is 512; 384 leaves headroom)
- **Default overlap:** 32 tokens, positioned at the *front* of the next chunk's window so it survives the context limit
- Token offsets are mapped back to source line numbers, so `lineStart`/`lineEnd` select exactly the embedded text
- A chunk that would exceed the budget is **split**, never truncated
- Chunks whose content is empty after trimming are not emitted
- Skips binary files via extension allowlist and null-byte detection
- Returns chunks with `filePath`, `lineStart`, `lineEnd`, `content`
- The tokenizer is loaded from `@xenova/transformers`; if it cannot load, chunking **fails loudly** rather than falling back to line-based splitting, which would reintroduce silent truncation

### `src/vector/embedder.js`

Generates 384-dimensional embeddings for code chunks. Two backends:

| Mode              | Provider        | Model                     | Requirements                                           |
| ----------------- | --------------- | ------------------------- | ------------------------------------------------------ |
| `local` (default) | transformers.js | `Xenova/all-MiniLM-L6-v2` | Model downloaded on first use (~23 MB), cached locally |
| `openai`          | OpenAI API      | `text-embedding-3-small`  | `OPENAI_API_KEY` env var                               |

**ONNX backend selection.** The native `onnxruntime-node` binding is used on glibc hosts. The WASM build (`onnxruntime-web`) is used only on musl — where the native binding crashes with `ERR_DLOPEN_FAILED` — or when the native load throws. The fallback is logged once, not per batch.

`numThreads` stays at **1** on the WASM path. Values above 1 fail to spawn the threaded WASM worker on this runtime (`ERR_WORKER_PATH` — the worker is created from a `blob:` URL, which Node rejects). Do not raise it.

The embedder exposes `modelId` and `dim`, which feed the reindex cache key (see below).

The local pipeline loads lazily on first embed call and falls back gracefully if unavailable.

### `src/vector/store.js`

SQLite-backed vector store using `better-sqlite3` + `@photostructure/sqlite-vec`.

**Schema:**

```sql
-- Chunk metadata and content
CREATE TABLE code_chunks (
  id INTEGER PRIMARY KEY,
  file_path TEXT NOT NULL,
  line_start INTEGER NOT NULL,
  line_end INTEGER NOT NULL,
  content TEXT NOT NULL
);

-- vec0 virtual table for vector search (cosine distance)
CREATE VIRTUAL TABLE vec_code_chunks USING vec0(
  id integer primary key,
  embedding float[384] distance_metric=cosine
);
```

**Query pattern (KNN):**

```sql
SELECT c.id, c.file_path, c.line_start, c.line_end, c.content, v.distance
FROM vec_code_chunks v
JOIN code_chunks c ON c.id = v.id
WHERE v.embedding MATCH ?
  AND v.k = ?
ORDER BY v.distance;
```

Uses WAL journal mode for concurrent read performance. Supports incremental upsert — removing and re-inserting chunks for a file path in a single transaction.

### `src/vector/indexer.js`

Orchestrates the full indexing pipeline:

1. **Scan** — Recursively walks the project directory, matching include/exclude glob patterns. Dot-prefixed directories are **not** skipped unconditionally; traversal is governed solely by the exclude patterns, so `.github/instructions/` and similar are indexed when the patterns match.
2. **Filter** — Skips binary files, secret-looking files, and files exceeding `maxFileSize` (default 500 KB)
3. **Stat fast path** — A synchronous `lstat` compares mtime and size against the per-file state stored in the DB (`code_files` table); unchanged files are skipped without being read
4. **Content hash** — Files that fail the stat check are read and SHA-256 hashed; a file whose bytes are unchanged (checkout, stash, rsync) refreshes its stat snapshot and skips embedding
5. **Chunk** — Splits each file into token-bounded chunks with front-of-window overlap
6. **Embed** — Generates embeddings for all chunks in a file (batched)
7. **Store** — Removes old chunks for the file, inserts new ones in a transaction
8. **Track** — Records the content hash and stat snapshot in the DB

**Incremental indexing:** Only processes files whose content has changed since the last index. The stat snapshot is the fast path; the content hash is the authority — content changed under a preserved mtime (the `rsync -a` case) is still detected. In a git work tree, clean files are identified by their blob SHA from `git ls-files -s` with zero file reads (dirty files are hashed locally via `git diff-index --raw HEAD`). Pass `--force` to re-index everything.

**State location:** Per-file hashes and stat snapshots live in the database itself (`code_files` table), never in a sidecar file — the state cannot outlive the database it describes, so a lost DB is always repopulated rather than silently skipped.

**Embedding cache:** Chunk embeddings are content-addressed in the `chunk_embeddings` table, keyed on the SHA-256 of the chunk text. Identical chunks — across files, branches, or clones — are embedded once, ever. Branch switches and fresh clones reuse existing vectors instead of re-embedding.

**Cache key:** The tracked state is gated by a `configHash` (stored in the `code_meta` table) covering the embedding model label, the **model identifier**, the **embedding dimension**, the token budget and overlap, and the include/exclude patterns. Changing any of these — including swapping to a different model of the same dimension — invalidates the state and forces a full reindex, rather than silently mixing vectors from incompatible spaces.

**Result:** `{ indexed, skipped, errors, removed, skippedByExclude, errorDetails }`.

### `src/tools/code/code.js`

The `code` tool unifies indexing and search behind a single `action` discriminator. Both actions operate on the same per-project sqlite-vec store. `action: "index"` dispatches indexing to a Piscina worker pool (the **primary** indexing path — invoked by the agent, not a CLI arg), indexing one or all configured projects **concurrently** so the work stays off the main event loop. `action: "search"` queries the store.

See [`docs/VECTOR_SEARCH.md`](./VECTOR_SEARCH.md) for the full subsystem reference: chunking, backend selection, cache invalidation, score semantics, and storage layout.

**Index results** carry the full per-project breakdown — `{ name, indexed, skipped, errors, removed, skippedByExclude, elapsedMs }` — so a long run reports what it did and where its coverage stopped.

```mermaid
graph TD
    CODE["code Tool"] --> ACT{"action"}
    ACT -->|"index"| IDX["indexCodeImpl"]
    IDX -->|"pool.run()"| POOL["Piscina worker pool"]
    POOL --> WK["indexerWorker.js"]
    WK --> RE["reindex()"]
    RE --> SCAN["Scan"]
    RE --> FILT["Filter"]
    RE --> MT["Stat fast path"]
    RE --> CHK["Chunk"]
    RE --> EMB["Embed"]
    RE --> STO["Store"]
    RE --> CACHE["Track hash + stat in DB"]
    STO --> DB["madz.db"]
    CACHE --> DB
    ACT -->|"search"| SC["searchCodeImpl"]
    SC --> PROJ["Resolve project"]
    PROJ --> OPEN["Open vector store"]
    OPEN --> MODE{"mode"}
    MODE -->|"vector"| EMB2["Embed query"]
    EMB2 --> VEC["KNN search"]
    MODE -->|"fulltext"| FTS["FTS5 search"]
    MODE -->|"hybrid"| EMB3["Embed query"]
    EMB3 --> HYB["Hybrid search (RRF)"]
    VEC --> FILT2["Apply fileFilter"]
    FTS --> FILT2
    HYB --> FILT2
    FILT2 --> FMT["Format results"]
    FMT --> OUT["Return to orchestrator/subagent"]
```

**Input schema** (`action` discriminates the two shapes):

| Field        | Type   | Default          | Description                                                                                                                   |
| ------------ | ------ | ---------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `action`     | string | required         | `index` or `search`                                                                                                           |
| `query`      | string | required (search) | Natural language query describing the code to find                                                                            |
| `topK`       | number | 5 (search)       | Number of results (1–50)                                                                                                      |
| `project`    | string | first configured | Project name from `vector.projects` in config.yaml                                                                            |
| `fileFilter` | string | optional (search) | Glob pattern to filter results (e.g., `src/tools/*.js`)                                                                       |
| `mode`       | string | `hybrid` (search) | Search mode: `vector` (semantic similarity), `fulltext` (keyword FTS5), or `hybrid` (both, merged via Reciprocal Rank Fusion) |
| `force`      | boolean | `false` (index)  | Force re-index all files, ignoring the stored content hashes and stat snapshots                                                                            |

**Output:** For `search`, a formatted list of matching code chunks with file paths, line ranges, content, and similarity scores (cosine distance for vector results, rank for full-text results, both for hybrid). For `index`, per-project `{ indexed, skipped, errors }` counts.

## Configuration

### `config.yaml`

```yaml
vector:
  model: local # "local" or "openai" — shared across all projects
  autoIndexOnSelect: false # Reindex a project automatically when selected from the projects view
  projects:
    madz:
      rootDir: . # Root directory to scan
      dbPath: memory/vectorSearch/madz.db
      tokenBudget: 384 # Max tokens per chunk (model limit is 512)
      tokenOverlap: 32 # Overlap tokens, kept inside the embedded window
      maxFileSize: 524288 # Max file size in bytes (500 KB)
      include:
        - "src/**/*.js"
        - "src/**/*.mjs"
        - "src/**/*.cjs"
      exclude:
        - "node_modules/**"
        - ".git/**"
        - ".worktrees/**"
        - "coverage/**"
        - "dist/**"
        - ".venv/**"
        - ".cache/**"
        - ".next/**"
        - ".turbo/**"
```

Each named project under `vector.projects` defines its own root directory, database path, and indexing rules. This allows multiple projects to be indexed independently — e.g., mounting external project directories into the container and adding a corresponding project entry. Independent projects are indexed **concurrently**, since each writes to its own database.

### Environment Variables

| Variable         | Purpose                       |
| ---------------- | ----------------------------- |
| `OPENAI_API_KEY` | Required when `model: openai` |

## Usage

### Indexing

Indexing is driven by the `code` tool's `index` action, available to any agent. It dispatches the work to a Piscina worker pool, so it runs off the main event loop:

```
code(action="index")                # Index all configured projects
code(action="index", project="madz")  # Index a single project
code(action="index", force=true)      # Force re-index all files
```

The CLI flag is a fallback that runs indexing inline (no worker pool):

```bash
# Index all configured projects (downloads model on first run)
node index.js --index-code

# Force re-index all files across all projects
node index.js --index-code --force
```

Both paths iterate over every project in `vector.projects`, creating or updating each project's database independently.

### Workflow

Indexing and search are two halves of one workflow. **You must index before you can search** — the `code` tool's `search` action returns a "Try running the indexCode tool first" hint when the store is empty. The typical flow is:

1. **Index** — run `code(action="index")` after adding code or changing project config, so the vector store reflects the current source tree.
2. **Search** — run `code(action="search")` to find code by meaning. Re-index when the code changes.

### Querying

Via the `code` tool's `search` action, available to any agent:

```
code(action="search", query="how does SSE streaming work", topK=3)
code(action="search", query="tool registration pattern", project="madz")
code(action="search", query="authentication flow", project="madz", fileFilter="src/tools/*.js")
code(action="search", query="tool registration pattern", mode="vector")    # pure semantic search
code(action="search", query="tool registration pattern", mode="fulltext")  # exact keyword match
```

The `project` parameter selects which indexed project to search. Defaults to the first configured project if omitted. The `mode` parameter overrides the configured `searchMode` for a single call.

**Score semantics differ by mode.** Each result carries a `score` whose meaning depends on the mode, and the direction is not the same across them:

| Mode       | `score` is              | Direction        |
| ---------- | ----------------------- | ---------------- |
| `hybrid`   | Fused RRF score         | **Higher** is better |
| `vector`   | Cosine distance         | **Lower** is better  |
| `fulltext` | BM25 rank               | **Lower** is better  |

In hybrid mode the RRF score is the only value that ordered the results and the only one comparable across rows — a row matched by both retrievals outscores one matched by a single retrieval. Do not sort or threshold on `score` across modes.

### Verification

```bash
# Check DB exists and count indexed chunks for a project
node -e "
const Database = require('better-sqlite3');
const db = new Database('memory/vectorSearch/madz.db');
console.log('Chunks:', db.prepare('SELECT COUNT(*) as c FROM code_chunks').get().c);
db.close();
"

# Test a semantic query against a specific project
node -e "
const { createVectorStore } = await import('./src/vector/store.js');
const { createEmbedder } = await import('./src/vector/embedder.js');
const store = await createVectorStore('memory/vectorSearch/madz.db');
store.init();
const embedder = createEmbedder({ model: 'local' });
const [vec] = await embedder.embed(['your query here']);
const results = store.search(vec, 5);
store.close();
console.log(JSON.stringify(results.map(r => r.filePath + ':' + r.lineStart + '-' + r.lineEnd + ' (' + r.distance.toFixed(4) + ')'), null, 2));
"
```

## Phased Goals

### Language Support

Language support is handled entirely through include patterns in each project's config. Whatever languages are present in the project — whether installed at Docker build time or mounted at runtime — just add their extensions to the project's `include` list. No per-language logic, no language-specific chunking, no per-project embedding models. The chunker treats all text as lines; the embedder works on any natural language or code text.

### Advanced Retrieval

The following are already implemented:

- **Hybrid search** (vector + keyword) — the default `searchMode`. `searchCode` runs both vector similarity and FTS5 keyword matching, merging results via Reciprocal Rank Fusion (RRF). Set `mode: vector` for pure semantic search or `mode: fulltext` for exact keyword matches.

The following remain future work:

- Reranking across multiple vector stores
- AST-aware chunking (function/class boundary preservation) as an alternative to fixed-size blocks

## Dependencies

| Package                      | Version    | Purpose                                                |
| ---------------------------- | ---------- | ------------------------------------------------------ |
| `@photostructure/sqlite-vec` | ^1.1.1     | SQLite vector search extension (production-ready fork) |
| `@xenova/transformers`       | ^2.17.2    | In-process transformer inference via ONNX Runtime      |
| `better-sqlite3`             | (existing) | Synchronous SQLite3 bindings                           |

## Storage Layout

```
memory/
├── vectorSearch/
│   ├── madz.db                  # SQLite database for the "madz" project
│   │                            # (chunks, vectors, FTS, per-file hashes + stat snapshots)
│   └── ...                      # Additional project databases as configured
└── checkpoints/                 # LangGraph checkpoint storage (separate concern)
    └── checkpoints.db
```
