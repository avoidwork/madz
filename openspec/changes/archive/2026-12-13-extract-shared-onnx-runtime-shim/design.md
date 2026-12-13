# Design

## Context

See proposal.md - Why. The ONNX runtime WASM shim is duplicated between `src/tools/audio/transcribe.js` and `src/vector/embedder.js`. `src/shared/` is the established location for cross-cutting utilities.

## Goals / Non-Goals

**Goals:** Extract the shim into `src/shared/onnxRuntime.js`; have both modules import it; preserve the once-per-process guard and musl detection.

**Non-Goals:** No behavior change. No change to the require-cache redirect semantics.

## Decisions

**Decision 1: Create `src/shared/onnxRuntime.js`.** Exports `getOrtWasmDir()`, `redirectOnnxRuntime()`, and `isMusl()`. The once-per-process guard and musl detection from embedder.js are the canonical behavior.

**Decision 2: `getOrtWasmDir()` path relative to the shared module.** The shared module lives at `src/shared/`, so the WASM dir is `../../node_modules/onnxruntime-web/dist/` (2 levels up to project root). Returns a path ending in `/` (trailing slash required by ORT).

**Decision 3: `redirectOnnxRuntime()` is idempotent.** Uses a once-per-process flag so the second call is a no-op, matching embedder.js.

**Decision 4: `isMusl()` detects musl hosts.** `glibcVersionRuntime` undefined → musl; defaults to the safer WASM path when the report is unavailable.

**Alternatives considered:**
- transcribe.js importing from embedder.js — rejected: an audio tool depending on the vector subsystem for a runtime shim is the wrong dependency direction.

## Risks / Trade-offs

- [WASM dir path wrong] → Computed relative to the shared module's location; verified by tests.
- [Require-cache redirect timing] → The redirect must run before any transformers import; preserved from embedder.js.

## Migration Plan

Pure refactor, no migration. Rollback = revert the PR.

## Open Questions

None.
