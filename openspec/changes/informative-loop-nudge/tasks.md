# Tasks

## 1. Loop Check Context

- [x] 1.1 Change `hasRepeatedChain`, `hasRepeatedRun`, and `hasRepeatedToolCall` in `src/stream/loopCheck.js` to return the matched context (`{ kind, detail }`) instead of `true`, and `null` otherwise; update `checkLoop` to return `{ looping, context }`. Verify: existing `tests/unit/stream/` loopCheck tests pass after updating assertions, and new tests assert the context shape for chain, run, and tool-call matches.
- [x] 1.2 Update `src/stream/loopDetectorWorker.js` to return the enriched verdict from `checkLoop`. Verify: worker-level tests (or detector tests with an injected runner) confirm the worker returns `{ looping, context }`.

## 2. Detector Context Propagation

- [x] 2.1 Add `flagContext` to `KindState` in `src/stream/loopDetector.js`; set it when a check flags; surface it via `settle()` and `end()` results while keeping `flagged`/boolean return semantics intact. Verify: detector unit tests confirm `settle`/`end` return the context alongside the boolean, and that `reset`/`release` clear it.
- [x] 2.2 Ensure late verdicts (checks completing after stream end) carry context through `settle`. Verify: a test with an injected slow runner confirms the context survives the late-verdict path.

## 3. consumeStream and runAgent Plumbing

- [x] 3.1 Capture the loop context at every flag site in `src/stream/consume.js` (message push, reasoning push, tool push, `endMessage` verdict, final `settle`) and return it as `loopContext` on the `consumeStream` result. Verify: tests modeled on `tests/unit/stream/loopDetectorMessageEnd.test.js` confirm `loopContext` reaches the result for tool and text loops, and is `null` when no loop is flagged.
- [x] 3.2 Pass `loopContext` through the `runAgent` result in `index.js`. Verify: the returned object from `runAgent` includes `loopContext` (covered by existing runAgent tests or a new assertion).

## 4. Informative Nudge in the TUI

- [x] 4.1 Add a nudge-composition helper in `src/tui/conversationArea.js` that builds the message from `loopContext`: tool loops name the tool ("You keep calling <tool> with the same arguments. Try a different approach."); text loops indicate repetition with an optional truncated (≤200 chars), sanitized quote; missing context falls back to "You're looping". Verify: unit tests cover tool-loop, text-loop, fallback, and truncation cases.
- [x] 4.2 Wire the helper into the loop-nudge dispatch (replacing the hardcoded "You're looping" at the `loop.action === "nudge"` branch). Verify: existing `decideLoopAction` tests still pass and the dispatch uses the composed message.

## 5. Integration Verification

- [x] 5.1 Run the scoped test suite for the changed modules (`tests/unit/stream/`, `tests/unit/tui/`), plus `npm run lint`. Verify: all pass with no regressions.

## Workflow follow-up

- Archive the OpenSpec change (sync delta specs into main specs — sync is mandatory).
- Update the PR title/description via update-pr.
- Post the audit comment on the PR.