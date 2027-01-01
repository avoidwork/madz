# Proposal

## Why

The TUI shows todos only when the agent narrates them. A long run updates todos silently through tool calls; the operator watches a spinner with no visibility into progress.

## What Changes

- Add `tui.todoDashboard` toggle (default true) to the TUI config
- Add a `TodoDashboard` component that reads the todo list from agent state and renders it live
- Each item shows status (pending, in progress, complete) with a progress ratio
- Panel updates as state changes without full TUI re-render

## Capabilities

### New Capabilities
- `tui-todo-dashboard`: Real-time todo progress rendering in the TUI

### Modified Capabilities

(none)

## Impact

- `src/config/schemas/tui.js` — new `todoDashboard` toggle
- `src/tui/todoDashboard.js` — new component
- `tests/unit/tui/todoDashboard.test.js` — new test file
- No new packages

## Non-goals

- Modifying the todo tool's storage or state shape
- Mutating todos from the TUI (read-only)
- Bypassing PII redaction