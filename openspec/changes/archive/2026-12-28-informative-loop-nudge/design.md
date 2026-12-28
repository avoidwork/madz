# Design

## Context

See proposal.md — Why. The detection pipeline (`src/stream/loopCheck.js` → `loopDetector.js`/`loopDetectorWorker.js` → `consume.js` → `index.js` → `conversationArea.js`) already computes the matched loop internally but returns bare booleans at every layer. The TUI's nudge is hardcoded ("You're looping", `conversationArea.js` line 678). The stream is abandoned on flag (`consume.js` line 413), so context must be captured at flag time.

## Goals / Non-Goals

**Goals:**
- Enrich the verdict at every layer with an additive loop-context object.
- Compose an informative nudge in the TUI with a safe generic fallback.

**Non-Goals:**
- No detection algorithm, threshold, window, or config changes.
- No changes to escalation (strike/compaction) or auto-continue logic.

## Decisions

1. **Context shape: `{ kind: "tool" | "text", detail: string }`.** A flat, serializable object crosses the Piscina worker boundary cleanly (structured clone). Alternative — a rich typed object with matched indices — was rejected: the worker boundary and the TUI only need a human-readable detail, and indices would leak detection internals into the nudge layer.
2. **Checks return `null | context` instead of `true`.** `hasRepeatedChain`/`hasRepeatedRun`/`hasRepeatedToolCall` return the matched context when they flag, `null` otherwise; `checkLoop` returns `{ looping, context }`. Alternative — keeping booleans and re-deriving the match — was rejected: it duplicates the matching logic and risks divergence.
3. **Detector keeps `flagged` boolean semantics, adds `flagContext`.** `KindState.flagged` stays a boolean (all existing truthiness checks and tests keep working); a sibling `flagContext` field carries the detail. `push`/`pushTool` keep returning booleans; a new accessor (or the existing `settle`/`end` results) surfaces the context. Alternative — changing `flagged` to an object — was rejected: it would break every existing boolean consumer for no gain.
4. **`consumeStream` returns `loopContext` alongside `loopDetected`.** Additive field on the result object; `index.js` passes it through `runAgent`. The TUI reads `response.loopContext` when composing the nudge.
5. **Nudge composition lives in the TUI, not the detector.** The detector reports facts; the TUI decides wording. This keeps detection logic provider-agnostic and wording testable in isolation.
6. **Text quotes are bounded and sanitized.** Any quoted repeated text is truncated (≤200 chars) and stripped of control characters before entering the nudge, so looped content is never re-injected at scale. Tool names are safe identifiers; tool targets are NOT quoted in the nudge (they can be large or sensitive) — only the tool name is named.

## Risks / Trade-offs

- [Worker return-shape change breaks the Piscina contract] → The worker already returns a boolean; returning an object is a structured-clone-safe change. Existing tests that assert boolean verdicts are updated in lockstep.
- [Context leaks detection internals into user-visible nudge] → The nudge only names the tool or gives a bounded hint; no indices, no raw targets.
- [Late verdicts (settle at turn end) lose context] → `settle`/`end` collect the flagged state's `flagContext` before release; tests cover the late-verdict path.
- [Subagent context mixes across subagents] → Context is captured per-stream (the same keyed state that already isolates detection), so it cannot cross subagent boundaries.

## Migration Plan

Purely additive; no migration. Rollback is a revert — the generic nudge remains the fallback whenever context is absent, so a partial rollout degrades to current behavior.