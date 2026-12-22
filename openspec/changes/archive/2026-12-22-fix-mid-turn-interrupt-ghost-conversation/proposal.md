# Proposal

## Why

Pressing ESC to interrupt a streaming response in the TUI leaves a ghost conversation: the conversation resumes from the wrong point (regression from PR 2572's turn-baseline restore), and a duplicate/echoed message appears. The checkpointer thread state diverges from what the TUI displays, so the next turn does not continue from the intended baseline.

## What Changes

- Fix the turn-baseline capture in `runAgent` (`index.js`) so it does not run incorrectly for the `resumeProvider`/clarify-resume path, where `input.messages` is empty and the baseline does not reflect the clarify pause.
- Fix `resetThreadState` (`index.js`) so an interrupt restores the thread to a baseline that preserves the clarify pause state rather than dropping it.
- Reconcile the checkpointer thread state with the in-memory `sessionState.getConversation()` so the displayed conversation matches the actual thread after an interrupt.
- Ensure no duplicate/echoed message appears after an interrupt.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `streaming-interruption`: The interrupt path must preserve the conversation baseline correctly so an interrupted turn's partial output is dropped while prior history and any clarify pause state are preserved, and the thread state must stay consistent with the displayed conversation.

## Impact

- `index.js` — `runAgent` (turn-baseline capture), `resetThreadState`, `resumeProvider`.
- `src/tui/conversationArea.js` — `handleInterrupt`, the hard-stream-error path.
- `src/session/stateManager.js` — conversation bookkeeping.
- Regression tests for the interrupt path.

## Non-goals

- No changes to the clarify tool's question/answer semantics beyond the interrupt interaction.
- No general refactoring of the session state manager.
- No unrelated TUI or provider changes.
