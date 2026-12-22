# Tasks

## 1. Fix the turn-baseline capture

- [ ] 1.1 In `index.js`, guard the `turnBaselineMessages` capture in `runAgent` so it does not run incorrectly for the `resumeProvider`/clarify-resume path (where `input.messages` is empty). Verify by reading the code and confirming the baseline is only captured for normal message dispatches.
- [ ] 1.2 Ensure the baseline captures the correct pre-pause state for a clarify pause. Verify by tracing the `resumeProvider` path and confirming the baseline reflects the clarify pause.

## 2. Reconcile thread state with displayed conversation

- [ ] 2.1 In `index.js`, ensure `resetThreadState` restores the thread to a baseline that preserves prior history and any clarify pause state. Verify by reading the code and confirming the reset drops only the aborted turn's partial output.
- [ ] 2.2 In `src/tui/conversationArea.js`, ensure `handleInterrupt` reconciles the checkpointer thread state with the in-memory `sessionState.getConversation()` so the displayed conversation matches the actual thread. Verify by reading the code and confirming no ghost conversation or duplicate message.

## 3. Add regression tests

- [ ] 3.1 Add a regression test covering interrupt during a normal turn, verifying the conversation continues linearly from the last complete turn. Verify the test passes.
- [ ] 3.2 Add a regression test covering interrupt during a clarify pause, verifying the clarify pause state is preserved and no wrong-point resume occurs. Verify the test passes.
- [ ] 3.3 Add a regression test verifying no duplicate/echoed message appears after an interrupt. Verify the test passes.

## 4. Verify

- [ ] 4.1 Run `npm run test` and `npm run coverage` in the worktree and confirm all tests pass with maintained coverage.
- [ ] 4.2 Run `npm run lint` and confirm no lint or formatting errors.
