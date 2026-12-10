# local-embeddings Specification

## Purpose
Enable local embedding inference via transformers.js with ONNX Runtime WASM backend on Alpine Linux (musl libc), where the native `onnxruntime-node` binding is unavailable.

## Requirements

### Requirement: Local embedding pipeline with WASM backend on Alpine/musl

The system SHALL redirect the native ONNX Runtime binding to the WASM build and configure the WASM backend only when the host C library is musl or the native binding fails to load, enabling local embeddings on Alpine Linux (musl libc) while using the native backend elsewhere.

#### Scenario: Native binding redirected to WASM before transformers import

- **WHEN** `getLocalPipeline()` is called on a musl host
- **THEN** the CJS require cache SHALL redirect `require("onnxruntime-node")` to `onnxruntime-web` BEFORE the `@xenova/transformers` module is imported

#### Scenario: No redirect on a glibc host

- **WHEN** `getLocalPipeline()` is called on a host reporting a glibc runtime version
- **THEN** the require cache SHALL NOT be redirected
- **AND** the native ONNX Runtime binding SHALL be used

#### Scenario: Redirect installed when the native load fails

- **WHEN** the native ONNX Runtime binding throws on load on any host
- **THEN** the system SHALL redirect to the WASM build and retry
- **AND** the fallback SHALL be logged once rather than per batch

#### Scenario: WASM backend configured before pipeline initialization

- **WHEN** the WASM backend is selected
- **THEN** the ONNX Runtime WASM backend SHALL be configured with `wasmPaths` (pointing to `onnxruntime-web/dist/` with trailing slash) and `proxy = false` before `pipeline()` is invoked
- **AND** `numThreads` SHALL remain 1, because values above 1 fail to spawn the threaded WASM worker on this runtime

#### Scenario: WASM backend configuration succeeds

- **WHEN** the WASM backend is configured and `pipeline()` is called
- **THEN** the pipeline SHALL initialize successfully and return a valid pipeline function

#### Scenario: Existing OpenAI fallback is preserved

- **WHEN** the local pipeline fails to initialize
- **THEN** the system SHALL fall back to the OpenAI embeddings API if an API key is configured

#### Scenario: Incremental indexing works after fix

- **WHEN** `codeIndex` is run a second time on the same project
- **THEN** unchanged files SHALL be skipped (mtime cache) and no re-embedding SHALL occur
