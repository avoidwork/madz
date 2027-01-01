# Proposal

## Why

The `todo` tool exists and the agent maintains structured task state, but the
TUI has no dedicated view for it — users must scroll through the conversation
to infer the agent's plan and progress. Deep Agents describes a real-time todo
list UI that tracks agent progress with status indicators; madz needs the same
visibility so users can see the plan at a glance.

## What Changes

- Add a `TodoPanel` TUI component (`src/tui/todoPanel.js`) that renders the
  agent's todo list live with pending / in-progress / completed status
  indicators and an aggregate progress summary (completed/total, percent).
- Add a pure todo store module (`src/tui/todoStore.js`) that folds `todo` tool
  stream events into renderable state, mirroring the `subagentStore.js`
  pattern (immutable updates, no React dependency).
- Route `todo` tool events from the streaming handler
  (`src/tui/conversationArea.js`) upward via a new `onTodoUpdate` callback;
  App (`src/tui/app.js`) holds the store state and resets it on new session.
- Add `PANELS.TODO` to `src/tui/panels.js` and the panel order.
- Add navigation: `Ctrl+O` toggles the TODO panel view (global key, like
  Ctrl+R/Ctrl+T); `/todos` slash command opens the panel (registered in
  `src/tui/commandParser.js`); Escape returns to conversation view.
- Support collapsible completed items and in-viewport scrolling for long
  lists (>20 items).
- Sanitize all todo content through the existing `sanitizeLine`
  (`src/tui/sanitize.js`) before render to prevent terminal escape sequence
  injection.
- Add help entries to `src/tui/commandHelp.js`.

No new packages — existing Ink/React infrastructure only. The `todo` tool
itself (`src/tools/todo/index.js`) is unchanged.

## Capabilities

### New Capabilities
- `tui-todo-panel`: Real-time todo progress dashboard in the TUI — live
  rendering of the agent's todo state with status indicators, aggregate
  progress, collapsible completed items, sanitized content, and panel
  navigation (Ctrl+O toggle, /todos command, Escape to return).

### Modified Capabilities
<!-- None: the todo tool's behavior and the streaming pipeline's contract are
     unchanged; the panel is a new consumer of existing events. -->

## Impact

- **Code**: `src/tui/todoStore.js` (new), `src/tui/todoPanel.js` (new),
  `src/tui/panels.js`, `src/tui/app.js`, `src/tui/conversationArea.js`,
  `src/tui/commandParser.js`, `src/tui/commandHelp.js`.
- **Tests**: `tests/unit/tui/todoStore.test.js` (new),
  `tests/unit/tui/todoPanel.test.js` (new), updates to panels/commandParser
  tests.
- **Dependencies**: none.
- **Security**: todo content is model/tool-supplied text; sanitization is
  mandatory before render (OWASP terminal injection).

## Non-goals

- No changes to the `todo` tool's data model, persistence, or actions.
- No inline conversation rendering of todos (rejected: noisy, no aggregate).
- No polling of the todo file from the TUI (event-derived state only).
- No persistence of panel visibility across sessions.
- No new npm packages.