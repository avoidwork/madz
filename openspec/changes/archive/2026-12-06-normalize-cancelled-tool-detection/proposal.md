# Proposal

## Why

The TUI answers the same question — "is this the synthetic cancelled tool message?" — through two different predicates, because the restored-history path carries a LangChain ToolMessage and the live-stream path carries a stream event with a different text field. Two entry points to one regex means two places a dependency rewording can break, which is exactly how issue 2280 happened.

## What Changes

- Collapse `isCancelledToolMessage` and `isCancelledToolEvent` in `src/shared/cancelledToolMessage.js` into a single `isCancelledTool` that accepts either shape.
- Update the two call sites: `toConversationExchange` in `src/agent/deepAgents.js` and the live-stream guard in `src/tui/conversationArea.js`.
- Retarget `tests/unit/stream/cancelledToolMessage.test.js` at the single predicate.

## Non-goals

- Changing `CANCELLED_TOOL_REGEX` — it was made structural in issue 2280 and stays as is.
- Changing the `status === "error"` gate. An absent status remains acceptable for stream events; unifying the gate would break the stream path.
- Changing `MessageList.setMessages` or `loadConversation` — both already read the `cancelled` flag correctly.
- Changing how streaming events are produced, or adding a UI indicator.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `tui-cancelled-tool-messages`: the requirement's content match is restated structurally (issue 2280 changed the wording but not this spec), and the requirement is extended to state that one detection signal serves both rendering paths.

## Impact

- `src/shared/cancelledToolMessage.js` — two exported predicates become one.
- `src/agent/deepAgents.js` — import and call site renamed.
- `src/tui/conversationArea.js` — import and call site renamed.
- `tests/unit/stream/cancelledToolMessage.test.js` — retargeted.
- No API, config, or dependency changes. No user-visible behavior change.