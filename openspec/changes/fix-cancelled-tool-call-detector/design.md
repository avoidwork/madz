# Design

## Context

See proposal.md — Why. The suppression logic in the TUI is correct; only the detector is stale. `src/shared/cancelledToolMessage.js` owns the pattern, and two call sites consume it: the live-stream guard in `src/tui/conversationArea.js` and the `cancelled` flag set by `toConversationExchange` in `src/agent/deepAgents.js`. A third path, `loadConversation` in `src/tui/conversationArea.js`, renders restored history and never consulted the flag.

## Goals / Non-Goals

**Goals:**
- One detector, structurally keyed, that survives a rewording of the dependency's trailing sentence.
- Both rendering paths — live stream and resume — honour the same rule.
- Tests that fail when the dependency rewords the message, rather than passing while the filter is dead.

**Non-Goals:**
- Not touching deepagents, its middleware registration, or provider history.
- Not adding a UI indicator for cancelled tool calls.

## Decisions

**Structural match over literal match.** The trailing sentence is the part deepagents has already changed once. Keying on the `Tool call <name> with id <id> did not complete` form survives the next rewording. Alternative considered: pinning the exact current string. Rejected — it reproduces the original failure mode, where a dependency upgrade silently reopens the leak and the suite keeps passing.

**Keep the `status === "error"` gate.** Without it, a real tool whose output happens to contain the phrase would be hidden from the user. Alternative considered: dropping the status check for simplicity. Rejected — over-suppression hides genuine tool failures, an observability regression.

**One source of truth.** No file other than `src/shared/cancelledToolMessage.js` may duplicate the pattern. Both call sites already import from it and continue to.

**Skip in `loadConversation`, not in `addMessage`.** `addMessage` is a general-purpose primitive used by every path; filtering there would silently drop messages for callers that never carry the flag. The skip belongs at the boundary that knows about restored history, mirroring the existing check in `src/tui/messageList.js`.

## Risks / Trade-offs

- A real tool printing text that matches the structural form with status "error" would be hidden → the form is narrow enough (`Tool call ... with id ... did not complete`) that accidental collision is negligible; the same trade-off the original design accepted.
- Fixtures updated without the regex (or vice versa) would leave the bug locked in → both change in the same commit, and the pinning case makes a rewording fail loudly.
- `loadConversation` skipping a flagged exchange changes what the resume view shows → that is the intended behavior; provider history is untouched, so the model still sees the message.