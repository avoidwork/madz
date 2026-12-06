# Proposal

## Why

deepagents' `patchDanglingToolCalls` middleware injects a synthetic `ToolMessage` whenever a tool call is left without a result. The TUI is meant to hide it — it is internal plumbing, not information for the user — but the detector that identifies it is pinned to a wording deepagents no longer emits. The filter matches nothing, so the synthetic message renders in both the live stream and restored history.

## What Changes

- Rewrite `CANCELLED_TOOL_REGEX` in `src/shared/cancelledToolMessage.js` to match the current message shape structurally (`Tool call <name> with id <id> did not complete`) instead of a literal phrase that no longer exists in the dependency.
- Keep the `status === "error"` gate so genuine tool failures still render.
- Skip exchanges flagged `cancelled: true` in `loadConversation` (`src/tui/conversationArea.js`), which is the path that actually runs on session resume.
- Update the test fixtures in `tests/unit/stream/cancelledToolMessage.test.js` and `tests/unit/tui/messageList.test.js` that assert the dead wording, and add a case pinning the current string so a future rewording fails loudly.

## Non-goals

- Changing deepagents or its middleware registration.
- Adding a new UI indicator for cancelled tool calls.
- Removing the synthetic message from provider history — it must stay so tool_call/tool_result pairing remains valid for strict providers.
- Changing `src/session/loader.js`; stored history keeps the message, only rendering changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `tui-cancelled-tool-messages`: the requirement's content match is restated structurally rather than as a literal phrase, and the restored-history scenario is extended to cover the resume path (`loadConversation`), which previously had no `cancelled` check at all.

## Impact

- `src/shared/cancelledToolMessage.js` — `CANCELLED_TOOL_REGEX` rewritten; module remains the single source of truth for the pattern.
- `src/tui/conversationArea.js` — `loadConversation` skips flagged exchanges; the live-stream guard at the `isCancelledToolEvent` call site is unchanged and starts working.
- `src/agent/deepAgents.js` — unchanged; `toConversationExchange` already sets `cancelled: true` and begins firing.
- `tests/unit/stream/cancelledToolMessage.test.js`, `tests/unit/tui/messageList.test.js` — fixtures updated to the current wording.
- No API, config, or dependency changes.