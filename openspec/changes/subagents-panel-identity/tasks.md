# Tasks

## 1. Identity plumbing

- [x] 1.1 In `src/stream/consume.js`, build a tool-call-id → `{ subagentType, description }` map from `on_tool_start` events (mode `tools`) for the `task` tool, and attach `subagentType`/`description` to each emitted `subagent_*` event by resolving the namespace id via `subagentId(namespace)`. Verify the identity-map unit tests in `tests/unit/stream/consume.test.js` pass.
- [x] 1.2 Add unit tests in `tests/unit/stream/consume.test.js` covering the identity map (identity attached when known, omitted when unknown). Verify `node --test tests/unit/stream/consume.test.js` passes.

## 2. Store

- [x] 2.1 In `src/tui/subagentStore.js`, persist `subagentType`, `description`, `status`, and `startedAt` per entry, and transition `status` (`running` → `done`/`error`) as events arrive. Verify the status-transition unit tests in `tests/unit/tui/subagentStore.test.js` pass.
- [x] 2.2 Add unit tests in `tests/unit/tui/subagentStore.test.js` covering identity persistence and status transitions. Verify `node --test tests/unit/tui/subagentStore.test.js` passes.

## 3. Panel

- [x] 3.1 In `src/tui/subagentsPanel.js`, render the real agent type as the header, the task description, a live status indicator, an expandable tool-call detail (input/output), and elapsed time. Verify the panel-rendering unit tests in `tests/unit/tui/subagentsPanel.test.js` pass.
- [x] 3.2 Add unit tests in `tests/unit/tui/subagentsPanel.test.js` covering agent-type header, description, status indicator, tool-call detail, and elapsed time. Verify `node --test tests/unit/tui/subagentsPanel.test.js` passes.

## 4. Verify

- [x] 4.1 Run `npm run test`, `npm run lint`, and `npm run coverage` in the worktree and confirm all pass.
