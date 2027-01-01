# Tasks

## 1. Todo Store (pure fold logic)

- [ ] 1.1 Create `src/tui/todoStore.js` with `createTodoStore()` and
  `updateTodoStore(store, event)` implementing snapshot replacement, targeted
  create/update/complete/delete mutations, `lastTouchedKey` tracking, and
  malformed-payload tolerance; verify with `tests/unit/tui/todoStore.test.js`
  covering snapshots, targeted mutations, immutability, and malformed events.
- [ ] 1.2 Add `PANELS.TODO` to `src/tui/panels.js` and `getPanelOrder()`;
  verify `tests/unit/tui/panels.test.js` passes with the new entry.

## 2. Todo Panel Component

- [ ] 2.1 Create `src/tui/todoPanel.js` rendering the aggregate summary
  (`n/m (p%)`), per-todo rows with status glyphs (completed/in-progress/
  pending), sanitized content via `sanitizeLine`, empty state, completed-item
  collapse toggle, and arrow/page-key scrolling with Escape to return; verify
  with `tests/unit/tui/todoPanel.test.js` covering mixed statuses, empty
  state, >20-item list, ANSI-sanitized content, and collapse behavior.

## 3. Wiring & Navigation

- [ ] 3.1 Route `todo` tool events in `src/tui/conversationArea.js`: forward
  `on_tool_start`/`on_tool_end` events with `name === "todo"` to a new
  `onTodoUpdate` prop; verify via the streaming-handler unit tests or a
  focused test that todo events reach the callback.
- [ ] 3.2 Wire App state in `src/tui/app.js`: `todoStore` state,
  `onTodoUpdate` folding, reset on new session, `TodoPanel` render branch,
  and the `Ctrl+O` global toggle; verify the app module loads and existing
  `tests/unit/tui/app.test.js` passes.
- [ ] 3.3 Register `/todos` in `src/tui/commandParser.js` view commands and
  add help entries to `src/tui/commandHelp.js`; verify commandParser tests
  cover `/todos` parsing to a view action and help text includes the new
  entries.

## 4. Integration Verification

- [ ] 4.1 Run the scoped test files (todoStore, todoPanel, panels,
  commandParser, app), `npm run lint`, and confirm the app starts without
  regression (`timeout 10 npm start`).

## Workflow follow-up

- Archive the change after implementation and audit pass.
- Verify the archived result.