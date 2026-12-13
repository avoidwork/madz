# Proposal

## Why

The ONNX runtime WASM shim — `getOrtWasmDir()` plus the `redirectOnnxRuntime()` require-cache hack — is duplicated between `src/tools/audio/transcribe.js` and `src/vector/embedder.js`. Both work around the same problem: `@xenova/transformers` requires `onnxruntime-node` at import time, which crashes on Alpine/musl. The workaround is delicate require-cache surgery that must run before any transformers import, and it is currently maintained in two places with slightly different guards.

## What Changes

- Create `src/shared/onnxRuntime.js` exporting `getOrtWasmDir()`, `redirectOnnxRuntime()`, and `isMusl()`.
- Refactor `src/tools/audio/transcribe.js` to import `getOrtWasmDir` and `redirectOnnxRuntime` from the shared module, removing its local copies.
- Refactor `src/vector/embedder.js` to import `getOrtWasmDir`, `redirectOnnxRuntime`, and `isMusl` from the shared module, removing its local copies and its local `onnxRedirected`/`wasmFallbackLogged` state where it duplicates the shim.
- Add unit tests in `tests/unit/shared/onnxRuntime.test.js`.

## Capabilities

### New Capabilities

None. This is a pure refactor — no spec-level behavior changes.

### Modified Capabilities

None. The `local-embeddings` capability's behavior (redirect native ONNX binding to WASM on musl) is preserved exactly; only the code location changes.

## Non-goals

- No change to model selection, pipeline loading logic, or the OpenAI fallback paths.
- No change to `numThreads`/`proxy` settings.
- No dependency changes.

## Impact

- `src/shared/onnxRuntime.js` (new)
- `src/tools/audio/transcribe.js` (refactor)
- `src/vector/embedder.js` (refactor)
- `tests/unit/shared/onnxRuntime.test.js` (new)
