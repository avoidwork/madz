# Proposal

## Why

The ONNX runtime WASM shim — `getOrtWasmDir()` plus the `redirectOnnxRuntime()` require-cache hack — is duplicated between `src/tools/audio/transcribe.js` and `src/vector/embedder.js`. Both modules work around the same problem (`@xenova/transformers` requires `onnxruntime-node` at import time, which crashes on Alpine/musl), but the workaround is maintained in two places with slightly different guards.

## What Changes

- Create `src/shared/onnxRuntime.js` exporting `getOrtWasmDir()`, `redirectOnnxRuntime()`, and `isMusl()`.
- Preserve the once-per-process guard and musl detection from embedder.js as the canonical behavior.
- Update `src/tools/audio/transcribe.js` and `src/vector/embedder.js` to import from the shared module and remove their local copies.

## Capabilities

### New Capabilities

None. Pure refactor with no spec-level behavior change.

### Modified Capabilities

None. No requirement changes.

## Impact

- `src/shared/onnxRuntime.js` — new shared module.
- `src/tools/audio/transcribe.js`, `src/vector/embedder.js` — import the shared shim.
- No API, dependency, or external behavior changes.

## Non-goals

- No change to the require-cache redirect semantics.
- No change to the musl detection logic.
