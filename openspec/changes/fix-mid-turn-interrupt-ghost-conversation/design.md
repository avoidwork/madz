# Design

## Context

See proposal.md - Why. The interrupt path in `src/tui/conversationArea.js` (`handleInterrupt`) calls `resetThreadState()` after clearing `pendingClarifyRef` and session-state cleanup. `resetThreadState` in `index.js` restores the checkpointer thread to `turnBaselineMessages` via `updateState` with `RemoveMessage({ id: "__remove_all__" })` plus the baseline.

The baseline is captured in `runAgent` (`index.js`) at the start of every turn via `agent.getState()`. Critically, `runAgent` is also called by `resumeProvider`, which resumes a paused `clarify` turn with `new Command({ resume: answer })`. That resume path has empty `input.messages`, so the baseline there is just the current thread state — which does not reflect the clarify pause.

## Goals / Non-Goals

**Goals:**
- Ensure the turn-baseline capture does not run incorrectly for the `resumeProvider`/clarify-resume path, or captures the correct pre-pause state.
- Reconcile the checkpointer thread state with the in-memory `sessionState.getConversation()` so the displayed conversation matches the actual thread.
- Ensure no duplicate/echoed message appears after an interrupt.
- Preserve the clarify pause state across an interrupt.

**Non-Goals:**
- No changes to the clarify tool's question/answer semantics beyond the interrupt interaction.
- No general refactoring of the session state manager.
- No unrelated TUI or provider changes.

## Decisions

### Decision 1: Guard the turn-baseline capture against the clarify-resume path

The baseline capture in `runAgent` must not run for the `resumeProvider`/clarify-resume path, where `input.messages` is empty and the baseline does not reflect the clarify pause. Instead, the baseline should be captured only for normal message dispatches (`callProvider`), where `input.messages` contains the incoming HumanMessage.

**Alternative considered:** Capture the baseline unconditionally but skip the reset for resumed turns. This is more fragile because it requires threading a flag through the resume path. Guarding the capture at the source is cleaner.

### Decision 2: Reconcile the two stores on interrupt

The checkpointer thread state (source of truth for the model's context) and the in-memory `sessionState.getConversation()` (what the TUI displays) must stay consistent after an interrupt. The fix ensures that after `resetThreadState` restores the thread to the baseline, the in-memory conversation is reconciled to match, so no ghost conversation or duplicate message appears.

**Alternative considered:** Rely on the existing `popExchange`/`removeLastAssistantToolCallMessage` cleanup. This is insufficient because it only cleans the in-memory store, not the checkpointer thread state.

### Decision 3: Preserve the clarify pause state across an interrupt

When an interrupt occurs during a clarify pause, the reset must not drop the clarify's pending state. The fix ensures the baseline used for the reset preserves the clarify pause state, so the conversation does not resume from the wrong point.

## Risks / Trade-offs

- [Risk: The fix touches the interrupt path, which is timing-sensitive] → Mitigation: Add regression tests covering interrupt during a normal turn, interrupt during a clarify pause, and resume after interrupt.
- [Risk: The checkpointer and in-memory conversation could still diverge in edge cases] → Mitigation: Reconcile both stores on interrupt and verify with tests.
- [Risk: The clarify-resume path could be broken by the guard] → Mitigation: Test the clarify pause followed by an interrupt explicitly.
