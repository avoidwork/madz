# Design

## Context

See proposal.md — Why. The TUI already has the infrastructure this change
needs: a panel-view system (`src/tui/panels.js`, `src/tui/app.js`), a pure
event-fold store pattern (`src/tui/subagentStore.js`), a streaming handler
that sees every tool event (`createStreamingHandler` in
`src/tui/conversationArea.js`), a slash-command dispatch table
(`src/tui/commandParser.js`), and terminal sanitization (`src/tui/sanitize.js`).
The `todo` tool (`src/tools/todo/index.js`) returns structured results:
`list` → `{ ok, todos, total }`, `create`/`update`/`complete`/`delete` →
`{ ok, key }`, errors → `{ ok: false, error }`.

## Goals / Non-Goals

**Goals:**
- Zero-latency live updates derived from stream events (no file polling).
- Pure, unit-testable store logic separated from React rendering.
- Consistent UX with the existing panels (Escape to return, view-command
  routing that does not interrupt streams).

**Non-Goals:**
- Changing the todo tool, its persistence, or its data model.
- Persisting panel visibility or todo state in the TUI layer.

## Decisions

### 1. Event-derived store, not file polling
The todo tool persists to `memory/tools/todo-<sessionId>.json`, but the TUI
derives state from `on_tool_start`/`on_tool_end` events where
`name === "todo"`. Rationale: instant updates, no I/O, and it reuses the
proven `subagentStore` architecture. Alternative (fs.watch/poll on the JSON
file) rejected: latency, I/O churn, and it would observe partial writes.

### 2. Store shape and fold semantics (`src/tui/todoStore.js`)
Pure module mirroring `subagentStore.js`:
- `createTodoStore()` → `{ todos: [], lastTouchedKey: null }`.
- `updateTodoStore(store, event)` → new store object (immutable, React-safe).
- Fold rules: on `on_tool_end` with a parseable payload — if `payload.todos`
  is an array, replace the list (snapshot); else if `payload.key` is a string,
  apply the targeted mutation recorded in the matching `on_tool_start` input
  (`action` + fields), or mark the keyed todo completed when the start input
  had `action: "complete"`. `lastTouchedKey` tracks the most recently mutated
  non-completed key for the in-progress indicator. Malformed payloads return
  the store unchanged.
- The streaming handler pairs `on_tool_start` (input carries `action`, `key`,
  etc.) with `on_tool_end` (output carries the result) so targeted mutations
  know what to apply.

### 3. Status derivation
`completed === true` → completed. Otherwise, if the key equals
`lastTouchedKey` → in_progress. Otherwise → pending. Derived at render time
from store state, so no separate status field can drift.

### 4. Panel component (`src/tui/todoPanel.js`)
Ink `Box`/`Text` rendering, styled after the simpler panels (not the
virtualized subagents panel — todo lists are bounded by `maxTodos`). Header
line with aggregate summary (`n/m (p%)`), then one row per todo: status
glyph, key, sanitized content (`sanitizeLine`), priority. Completed items
collapsible via a toggle key handled in the panel's own `useInput({ isActive })`
(`c` collapses/expands completed). List scrolls with arrow/page keys via the
existing scroll pattern. Escape → `onViewChange("conversation")`.

### 5. Navigation
- `PANELS.TODO = "todos"` added to `panels.js` + `getPanelOrder()` (after
  SUBAGENTS, before SYSTEM).
- `Ctrl+O` in `app.js`'s global `useInput` (before the panel-view early
  return, like Ctrl+R/Ctrl+T): toggles between TODO and CONVERSATION.
- `/todos` registered in the `commandParser.js` view-command table —
  `isViewCommand` derives from the parse result, so stream-safe switching
  works automatically.
- Help entries in `commandHelp.js` (Toggles: `Ctrl+O`; Command: `/todos`).

### 6. Wiring
`conversationArea.js` streaming handler: when `event.name === "todo"` on
`on_tool_start`/`on_tool_end`, call `onTodoUpdate?.(event)` in addition to
existing handling (the event still renders in the conversation as a normal
tool call). App holds `todoStore` state via `useState`, folds events with
`updateTodoStore`, resets via `createTodoStore()` in `handleNewSession`, and
passes the store to `TodoPanel` in the panel render branch.

## Risks / Trade-offs

- [Store reflects tool-call results, not direct file edits] → Acceptable: the
  agent is the only writer; the panel is a progress view, not an editor.
- [Malformed tool payloads could corrupt state] → Fold rules ignore anything
  that does not match the expected shapes; store returns unchanged.
- [Ctrl+O conflicts] → Verified unbound in `app.js` (Ctrl+F/R/T, Tab, Esc
  taken); documented in help.
- [Long lists overflow the viewport] → Completed-collapse toggle plus
  arrow/page-key scrolling within the panel; list is bounded by
  `config.memory.maxTodos`.
- [Terminal injection via todo content] → All content passes `sanitizeLine`
  before render; covered by a unit test.