# Tasks

## 1. Shared module

- [x] 1.1 Create `src/shared/onnxRuntime.js` exporting `getOrtWasmDir()`, `redirectOnnxRuntime()`, and `isMusl()` with the canonical once-per-process guard and musl detection, and verify the new shared module tests pass

## 2. Refactor modules

- [x] 2.1 Update `src/tools/audio/transcribe.js` to import from the shared module and remove its local copies, and verify transcribe tests pass
- [x] 2.2 Update `src/vector/embedder.js` to import from the shared module and remove its local copies, and verify embedder tests pass

## 3. Verification

- [x] 3.1 Run the relevant test suite (audio transcribe, vector embedder, shared onnxRuntime) and lint, and verify all pass
