# Tasks

## 1. Fix the turn-baseline capture

- [x] 1.1 In `index.js`, fix the `turnBaselineMessages` capture in `runAgent` so the baseline is the thread state at the start of the turn (prior history, or the paused state for a clarify resume), excluding the incoming HumanMessage. Verify by reading the code and confirming the baseline does not include the incoming message.
- [x] 1.2 Ensure the baseline captures the correct pre-pause state for a clarify pause. Verify by tracing the `resumeProvider` path and confirming the baseline reflects the paused thread state.

## 2. Reconcile thread state with displayed conversation

- [x] 2.1 In `index.js`, ensure `resetThreadState` restores the thread to a baseline that preserves prior history and any clarify pause state. Verify by reading the code and confirming the reset drops only the aborted turn's partial output.
- [x] 2.2 In `src/tui/conversationArea.js`, ensure `handleInterrupt` reconciles the checkpointer thread state with the in-memory `sessionState.getConversation()` so the displayed conversation matches the actual thread. Verify by reading the code and confirming no ghost conversation or duplicate message.

## 3. Add regression tests

- [x] 3.1 Add a regression test covering interrupt during a normal turn, verifying the conversation continues linearly from the last complete turn. Verify the test passes.
- [x] 3.2 Add a regression test covering interrupt during a clarify pause, verifying the clarify pause state is preserved and no wrong-point resume occurs. Verify the test passes.
- [x] 3.3 Add a regression test verifying no duplicate/echoed message appears after an interrupt. Verify the test passes.

## 4. Verify

- [x] 4.1 Run `npm run test` and `npm run coverage` in the worktree and confirm all tests pass with maintained coverage.
- [x] 4.2 Run `npm run lint` and confirm no lint or formatting errors.
