# embedding Specification

## Purpose
TBD - created by archiving change sqlite-vec-code-search. Update Purpose after archive.

## Requirements

### Requirement: Embedder provides local inference via transformers.js

The system SHALL use `@xenova/transformers` with `Xenova/all-MiniLM-L6-v2` as the primary embedding provider, producing 384-dimensional vectors entirely in-process, using the native ONNX Runtime backend where the host supports it.

#### Scenario: Local embedding returns Float32Array

- **WHEN** a text string is passed to the local embedder
- **THEN** a Float32Array of length 384 is returned
- **AND** no external API calls are made

#### Scenario: Model is loaded lazily on first use

- **WHEN** the embedder is created but not yet used
- **THEN** no model is loaded into memory
- **AND** the model is loaded only when `embed()` is first called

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

### Requirement: Embedder selects the ONNX backend by libc

The system SHALL use the native ONNX Runtime backend when the host C library supports it, and SHALL fall back to the WASM build only when the native backend is unavailable or fails to load.

#### Scenario: Native backend used on a glibc host

- **WHEN** the local embedding pipeline is initialized on a host whose C library reports a glibc runtime version
- **THEN** the native ONNX Runtime binding is used
- **AND** the require-cache redirect to the WASM build is not installed

#### Scenario: WASM fallback on musl

- **WHEN** the local embedding pipeline is initialized on a musl host
- **THEN** the require-cache redirect to the WASM build is installed before the transformers module is imported
- **AND** the WASM backend is configured and the pipeline initializes

#### Scenario: WASM fallback when the native load fails

- **WHEN** the native ONNX Runtime binding throws on load
- **THEN** the system falls back to the WASM backend rather than failing
- **AND** the fallback is logged once, not once per batch

### Requirement: Embedder exposes its model identity

The system SHALL expose the embedding model identifier and vector dimension on the embedder instance, as the single source of truth for cache invalidation.

#### Scenario: Model identity is readable

- **WHEN** an embedder is created
- **THEN** it exposes the model identifier and the embedding dimension
- **AND** consumers can use these values without duplicating the constants

#### Scenario: Dimension is defined once

- **WHEN** the embedding dimension is referenced across the vector subsystem
- **THEN** it resolves to a single definition rather than duplicated literals
