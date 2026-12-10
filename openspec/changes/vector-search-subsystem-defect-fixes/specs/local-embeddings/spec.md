# Spec Delta: local-embeddings

## MODIFIED Requirements

### Requirement: Local embedding pipeline with WASM backend on Alpine/musl
The system SHALL redirect the native ONNX Runtime binding to the WASM build and configure the WASM backend before initializing the local embedding pipeline ONLY when the host is musl-based (detected via the absence of `glibcVersionRuntime` in the process report) or when the native backend fails to load. On glibc hosts with a working native binding, the WASM redirect SHALL NOT be applied.

#### Scenario: Native binding redirected to WASM before transformers import
- **WHEN** `getLocalPipeline()` is called on a musl-based host
- **THEN** the CJS require cache SHALL redirect `require("onnxruntime-node")` to `onnxruntime-web` BEFORE the `@xenova/transformers` module is imported

#### Scenario: No redirect on glibc
- **WHEN** `getLocalPipeline()` is called on a glibc host where the native binding loads
- **THEN** no WASM redirect is applied and the native backend is used

#### Scenario: WASM backend configured before pipeline initialization
- **WHEN** the WASM backend is selected (musl or native load failure)
- **THEN** the ONNX Runtime WASM backend SHALL be configured with `wasmPaths` (pointing to `onnxruntime-web/dist/` with trailing slash) and `proxy = false` before `pipeline()` is invoked
- **AND** `numThreads` SHALL NOT be pinned to 1

#### Scenario: WASM backend configuration succeeds
- **WHEN** the WASM backend is configured and `pipeline()` is called
- **THEN** the pipeline SHALL initialize successfully and return a valid pipeline function

#### Scenario: Existing OpenAI fallback is preserved
- **WHEN** the local pipeline fails to initialize
- **THEN** the system SHALL fall back to the OpenAI embeddings API if an API key is configured

#### Scenario: Incremental indexing works after fix
- **WHEN** `codeIndex` is run a second time on the same project
- **THEN** unchanged files SHALL be skipped (mtime cache) and no re-embedding SHALL occur