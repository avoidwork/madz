# Spec Delta: embedding

## MODIFIED Requirements

### Requirement: Embedder provides local inference via transformers.js
The system SHALL use `@xenova/transformers` with `Xenova/all-MiniLM-L6-v2` as the primary embedding provider, producing 384-dimensional vectors entirely in-process. The embedder SHALL expose its `modelId` and embedding `dim` as properties so callers have a single source of truth for model identity.

#### Scenario: Local embedding returns Float32Array
- **WHEN** a text string is passed to the local embedder
- **THEN** a Float32Array of length 384 is returned
- **AND** no external API calls are made

#### Scenario: Model is loaded lazily on first use
- **WHEN** the embedder is created but not yet used
- **THEN** no model is loaded into memory
- **AND** the model is loaded only when `embed()` is first called

#### Scenario: Embedder exposes model identity
- **WHEN** an embedder is created
- **THEN** it exposes `modelId` (e.g. `Xenova/all-MiniLM-L6-v2`) and `dim` (384)
- **AND** these values reflect the model actually used for embedding

## ADDED Requirements

### Requirement: Embedder uses the native ONNX backend when available
The system SHALL use the native `onnxruntime-node` backend for local inference on glibc hosts, and SHALL fall back to the WASM backend only when the host is musl-based or the native backend fails to load. A fallback SHALL be logged once, not per batch.

#### Scenario: Native backend used on glibc
- **WHEN** the local pipeline initializes on a glibc host where `onnxruntime-node` loads successfully
- **THEN** inference runs on the native backend
- **AND** no WASM redirect is applied

#### Scenario: WASM fallback on native load failure
- **WHEN** the native backend fails to load
- **THEN** the embedder falls back to the WASM backend without throwing
- **AND** a single log entry records the fallback

#### Scenario: Embeddings are equivalent across backends
- **WHEN** the same fixed string is embedded on the native and WASM backends
- **THEN** the resulting vectors have cosine similarity greater than 0.999

### Requirement: Embedder falls back to OpenAI API
The system SHALL fall back to OpenAI `text-embedding-3-small` when the local transformers.js model is unavailable or fails to load.

#### Scenario: Fallback on model load failure
- **WHEN** the transformers.js pipeline fails to initialize
- **THEN** the embedder falls back to OpenAI embeddings API
- **AND** returns a Float32Array of length 1536 (OpenAI dimension)

#### Scenario: Fallback on embedding failure
- **WHEN** the local model exists but `embed()` throws an error
- **THEN** the embedder retries with OpenAI embeddings API
- **AND** returns the result from OpenAI

### Requirement: Embedder handles batch embedding
The system SHALL accept an array of text strings and return an array of Float32Array embeddings.

#### Scenario: Batch embedding
- **WHEN** an array of 3 text strings is passed to `embed()`
- **THEN** an array of 3 Float32Array embeddings is returned
- **AND** each embedding has the same dimensionality