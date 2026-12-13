# Design

## Context

See proposal.md - Why. The ONNX runtime WASM shim is duplicated in `src/tools/audio/transcribe.js` (lines 31-55) and `src/vector/embedder.js` (lines 31-72). Both modules are ESM (`"type": "module"`), and the project already has a `src/shared/` directory for cross-cutting modules (`logger.js`, `clarifyPrompt.js`, `cancelledToolMessage.js`).

## Goals / Non-Goals

**Goals:**
- Consolidate the shim into one reviewed module with a single source of truth.
- Preserve the canonical once-per-process guard and musl detection from `embedder.js`.
- Keep the require-cache redirect running before any `@xenova/transformers` import.

**Non-Goals:**
- No change to backend selection logic, `numThreads`/`proxy` settings, or model selection.
- No change to the OpenAI fallback paths.

## Decisions

**Decision 1: New module `src/shared/onnxRuntime.js`.**
The shared module computes its own WASM path relative to `src/shared/` (`../../node_modules/onnxruntime-web/dist/`), which is depth 2 from `node_modules`. This resolves the differing relative depths at the two call sites (transcribe used `../../../`, embedder used `../../`) centrally.

**Decision 2: Export `isMusl()` from the shared module.**
`embedder.js` uses `isMusl()` for backend selection (native on glibc, WASM on musl). Moving it to the shared module keeps the musl detection logic co-located with the redirect it gates.

**Decision 3: Keep `redirectOnnxRuntime()` idempotent.**
The once-per-process guard (`onnxRedirected`) is preserved as the canonical behavior. `embedder.js`'s fallback path calls `redirectOnnxRuntime()` a second time; the guard makes that a no-op. The shared module owns this state internally.

**Decision 4: `skip_specs: true`.**
This is a pure refactor — no spec-level behavior changes. The `local-embeddings` capability's behavior is preserved exactly. Per OpenSpec guidance, a zero-delta change must set `skip_specs: true` rather than inventing a requirement.

**Alternatives considered:**
- *transcribe.js imports from embedder.js* — rejected: an audio tool depending on the vector subsystem for a runtime shim is the wrong dependency direction.
- *Inline the shim in a single existing module* — rejected: neither `transcribe.js` nor `embedder.js` is a natural home for a shared runtime concern; `src/shared/` is the established location.

## Risks / Trade-offs

- [Path depth regression] → The shared module computes its own path relative to `src/shared/`; unit test asserts a trailing-slash path and the existing audio/embedder tests exercise the real path.
- [Idempotency regression] → The once-per-process guard is preserved and unit-tested (second call is a no-op).
- [musl detection regression] → `isMusl()` is exported and unit-tested; existing embedder tests that reference `isMusl` continue to pass.
