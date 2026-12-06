# Tasks

## 1. Detector

- [ ] 1.1 Collapse `isCancelledToolMessage` and `isCancelledToolEvent` in `src/shared/cancelledToolMessage.js` into a single exported `isCancelledTool` that reads text from `content`, then `data?.text`, then `text`, and preserves the status gate (`data?.status ?? status`; absent is okay, non-"error" is rejected); verify `tests/unit/stream/cancelledToolMessage.test.js` passes against it
- [ ] 1.2 Retarget `tests/unit/stream/cancelledToolMessage.test.js` at `isCancelledTool`, keeping every existing case and adding one for a status-less stream event; verify the suite passes and that a `status: "success"` message with the same text is still not suppressed

## 2. Call sites

- [ ] 2.1 Update the import and call in `src/agent/deepAgents.js` (`toConversationExchange`) to `isCancelledTool`; verify `cancelled: true` is still set for a cancelled tool message
- [ ] 2.2 Update the import and call in the live-stream guard in `src/tui/conversationArea.js` to `isCancelledTool`, leaving `debouncedContextUpdate` running before the check; verify no `tool` segment is produced for a cancelled event
- [ ] 2.3 Grep `src/` and `tests/` for `isCancelledToolMessage` and `isCancelledToolEvent`; verify no references remain

## 3. Verification

- [ ] 3.1 Run `npm run test`, `npm run lint`, and `npm run coverage`; verify all pass with no regressions