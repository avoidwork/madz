# Proposal

## Why

The ONNX runtime WASM shim — `getOrtWasmDir()` plus the `redirectOnnxRuntime()` require-cache hack — is duplicated between `src/tools/audio/transcribe.js` and `src/vector/embedder.js`. Both work around the same problem: `@xenova/transformers` requires `onnxruntime-node` at import time, which crashes on Alpine/musl. The workaround is delicate (require-cache surgery that must run before any transformers import) and is currently maintained in two places with slightly different guards. Consolidating it into one reviewed module reduces the chance of an unreviewed second copy diverging.

## What Changes

- Create `src/shared/onnxRuntime.js` exporting `getOrtWasmDir()`, `redirectOnnxRuntime()`, and `isMusl()`.
- Refactor `src/vector/embedder.js` to import these from the shared module, removing its local definitions.
- Refactor `src/tools/audio/transcribe.js` to import these from the shared module, removing its local definitions.
- Preserve the once-per-process guard and musl detection from embedder.js as the canonical behavior.
- Add `tests/unit/shared/onnxRuntime.test.js` covering the shared module.

## Capabilities

### New Capabilities

This is a pure refactor with no spec-level behavior change. The `skip_specs: true` marker is set in `.openspec.yaml`.

### Modified Capabilities

None.

## Impact

- **Code**: `src/shared/onnxRuntime.js` (new), `src/vector/embedder.js`, `src/tools/audio/transcribe.js`.
- **Tests**: `tests/unit/shared/onnxRuntime.test.js` (new); existing `tests/unit/vector/embedder.test.js` and `tests/unit/tools/audio.test.js` must continue to pass.
- **Dependencies**: None — pure refactor of existing code.

## Non-goals

- No change to the actual ONNX/transformers loading logic beyond consolidation.
- No change to the WASM path resolution semantics.
- No new external dependencies.
