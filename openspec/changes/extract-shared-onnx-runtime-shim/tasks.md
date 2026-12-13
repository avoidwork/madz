# Tasks

## 1. Shared Module

- [ ] 1.1 Create `src/shared/onnxRuntime.js` exporting `getOrtWasmDir()`, `redirectOnnxRuntime()`, and `isMusl()`, and verify the module imports cleanly with `node -e "import('./src/shared/onnxRuntime.js')"`.
- [ ] 1.2 Implement `getOrtWasmDir()` to resolve `../../node_modules/onnxruntime-web/dist/` relative to `src/shared/` with a trailing slash, and verify a unit test asserts the path ends in `/`.
- [ ] 1.3 Implement `redirectOnnxRuntime()` with a once-per-process guard performing the require-cache redirect of `onnxruntime-node` → `onnxruntime-web`, and verify a unit test asserts the second call is a no-op.
- [ ] 1.4 Implement `isMusl()` detecting a non-glibc host via `process.report` and defaulting to `true` when the report is unavailable, and verify a unit test covers the detection logic.

## 2. Refactor Call Sites

- [ ] 2.1 Refactor `src/tools/audio/transcribe.js` to import `getOrtWasmDir` and `redirectOnnxRuntime` from the shared module, removing its local copies, and verify `tests/unit/tools/audio.test.js` passes.
- [ ] 2.2 Refactor `src/vector/embedder.js` to import `getOrtWasmDir`, `redirectOnnxRuntime`, and `isMusl` from the shared module, removing its local copies and local `onnxRedirected`/`wasmFallbackLogged` state where it duplicates the shim, and verify `tests/unit/vector/embedder.test.js` passes.

## 3. Tests & Verification

- [ ] 3.1 Add `tests/unit/shared/onnxRuntime.test.js` covering `getOrtWasmDir()` trailing-slash path, `redirectOnnxRuntime()` idempotency, and `isMusl()` logic, and verify the test passes.
- [ ] 3.2 Run `npm run test` and `npm run lint` and verify both pass with no regressions.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
