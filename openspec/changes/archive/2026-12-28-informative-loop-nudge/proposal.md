# Proposal

## Why

When the streaming loop detector flags a loop, the TUI sends the model a generic silent nudge ("You're looping") that gives no signal about *what* looped. The detector already computes the matched loop internally — the repeated tool name+target, or the repeated word chain/run — but discards it. An informative nudge gives the model a concrete target to break out of, reducing the strikes needed to escape and the chance of escalating to context compaction.

## What Changes

- Loop check functions (`hasRepeatedChain`, `hasRepeatedRun`, `hasRepeatedToolCall` in `src/stream/loopCheck.js`) return the matched loop context instead of a bare boolean.
- The loop detector (`src/stream/loopDetector.js`, `loopDetectorWorker.js`) carries the context in its verdict; `push`, `pushTool`, `settle`, and `end` surface it.
- `consumeStream` (`src/stream/consume.js`) captures the context at flag time and returns it as a new `loopContext` field; `index.js` passes it through the `runAgent` result.
- The TUI (`src/tui/conversationArea.js`) composes the nudge from the context: tool loops name the tool; text loops get a repeating-text hint with an optional truncated quote. Missing context falls back to the generic "You're looping".
- No detection algorithm, threshold, or config changes.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `streaming-loop-detection`: The "Silent Loop Nudge" requirement changes — the nudge is no longer a fixed generic message; it SHALL describe what looped (the repeated tool call, or a hint about the repeated text) when loop context is available, falling back to the generic message otherwise. A new requirement covers loop context capture and propagation.

## Impact

- **Code:** `src/stream/loopCheck.js`, `src/stream/loopDetector.js`, `src/stream/loopDetectorWorker.js`, `src/stream/consume.js`, `index.js`, `src/tui/conversationArea.js`.
- **Tests:** `tests/unit/stream/` (loopCheck, loopDetector, consumeStream), `tests/unit/tui/` (nudge composition).
- **APIs:** The detector's verdict shape and `consumeStream`'s return object gain an additive field; existing callers degrade gracefully.
- **Dependencies:** None.

## Non-goals

- No changes to detection thresholds, window sizes, or matching algorithms.
- No changes to escalation logic (strike counting, compaction) or auto-continue behavior.
- No new configuration fields.