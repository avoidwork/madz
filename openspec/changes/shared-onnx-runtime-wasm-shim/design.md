# Design

## Context

See proposal.md - Why. The ONNX runtime WASM shim is duplicated in `src/tools/audio/transcribe.js` and `src/vector/embedder.js`. Both resolve `onnxruntime-web/dist/` and redirect the require cache so `require("onnxruntime-node")` resolves to the WASM build, avoiding the `ERR_DLOPEN_FAILED` crash on Alpine/musl. The redirect must run before any `@xenova/transformers` import.

## Goals / Non-Goals

**Goals:**
- Consolidate the shim into a single shared module `src/shared/onnxRuntime.js`.
- Preserve the once-per-process guard and musl detection from embedder.js as canonical behavior.
- Route both consumers through the shared module.

**Non-Goals:**
- No change to ONNX/transformers loading semantics.
- No change to WASM path resolution.
- No new external dependencies.

## Decisions

**Decision 1: Shared module location.** Place the shim in `src/shared/onnxRuntime.js`, mirroring the existing `src/shared/logger.js` cross-cutting utility pattern. This is the correct dependency direction — both the audio tool and the vector subsystem depend on a shared utility, rather than the audio tool depending on the vector subsystem (rejected alternative).

**Decision 2: Canonical behavior from embedder.js.** `redirectOnnxRuntime()` uses a module-level `onnxRedirected` flag so the second call is a no-op, and `isMusl()` detects musl via `process.report?.getReport?.()?.header.glibcVersionRuntime` being undefined, defaulting to `true` (safe WASM path) on error. These are preserved as canonical.

**Decision 3: transcribe.js routing.** transcribe.js currently calls `redirectOnnxRuntime()` unconditionally in `loadWhisperPipeline()`. It routes through the shared idempotent function, keeping its existing call site. The shared function's idempotency makes the unconditional call safe.

**Decision 4: No transformers import in the shared module.** The shared module must not import `@xenova/transformers` at module load, since the redirect must run before any transformers import. It only uses `node:module`, `node:url`, and `node:path`.

**Decision 5: skip_specs.** This is a pure refactor with no spec-level behavior change, so `skip_specs: true` is set in `.openspec.yaml` rather than inventing a requirement.

## Risks / Trade-offs

- [The require-cache redirect is a supply-chain-adjacent hack] → Consolidating into one reviewed module reduces the chance of an unreviewed second copy diverging.
- [`require.resolve("onnxruntime-node")` may throw if not installed] → The shared module's `redirectOnnxRuntime` preserves the existing behavior; the redirect is only invoked in the local-inference code paths where onnxruntime-node is expected to be present.
- [WASM dir may be missing] → `getOrtWasmDir()` only computes a path; no existence check is performed, matching existing behavior.
