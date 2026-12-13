# Tasks

## 1. Shared Module

- [ ] 1.1 Create `src/shared/onnxRuntime.js` exporting `getOrtWasmDir()`, `redirectOnnxRuntime()`, and `isMusl()`, preserving the once-per-process guard and musl detection from embedder.js. Verify the module imports cleanly with `node -e "import('./src/shared/onnxRuntime.js').then(m => console.log(Object.keys(m)))"` and lists all three exports.
- [ ] 1.2 Add `tests/unit/shared/onnxRuntime.test.js` covering `getOrtWasmDir()` trailing slash, `redirectOnnxRuntime()` idempotency, and `isMusl()` detection. Verify `node --test tests/unit/shared/onnxRuntime.test.js` passes.

## 2. Refactor Consumers

- [ ] 2.1 Refactor `src/vector/embedder.js` to import `getOrtWasmDir`, `redirectOnnxRuntime`, and `isMusl` from `src/shared/onnxRuntime.js`, removing its local definitions. Verify `node --test tests/unit/vector/embedder.test.js` passes.
- [ ] 2.2 Refactor `src/tools/audio/transcribe.js` to import `getOrtWasmDir` and `redirectOnnxRuntime` from `src/shared/onnxRuntime.js`, removing its local definitions. Verify `node --test tests/unit/tools/audio.test.js` passes.

## 3. Verification

- [ ] 3.1 Run the full test suite (`npm run test`) and lint (`npm run lint`) and verify all pass.
