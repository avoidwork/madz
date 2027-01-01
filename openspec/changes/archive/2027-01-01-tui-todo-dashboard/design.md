# Design

## Context

The TUI (`src/tui/`) uses Ink (React for terminals). Panels are React components that read state via hooks. The todo tool stores items as JSON in `memory/tools/todo-<sessionId>.json` with fields: `key`, `content`, `status` (pending/in-progress/completed), `priority`, `createdAt`, `updatedAt`.

The `TuiSchema` already has boolean toggles for status-bar elements. A `todoDashboard` toggle follows the same pattern.

## Goals / Non-Goals

**Goals:**
- A `TodoDashboard` component that reads todos from state and renders them
- Progress ratio computation
- Height bounding
- Config toggle

**Non-Goals:**
- Changing the todo tool's storage
- Mutating todos from the TUI
- Real-time file watching (the component reads on each render cycle)

## Decisions

1. **New component `src/tui/todoDashboard.js`.** Exports a `TodoDashboard` React component. Rationale: follows the existing panel pattern (memoryPanel, skillsPanel).

2. **Config toggle on `TuiSchema`.** `todoDashboard: z.boolean().default(true)`. Rationale: consistent with existing toggles.

3. **Pure rendering module `src/tui/todoRenderer.js`.** Exports `computeProgress(todos)` and `renderTodoItem(todo)` as pure functions, testable without Ink. The component uses these. Rationale: separates logic from rendering for testability.

4. **Height bounding via `useWindowSize`.** The component computes available rows and slices the list. Rationale: same pattern as memoryPanel.

## Risks / Trade-offs

- **Rapid updates** → The component reads on each render; Ink's reconciliation handles diffing.
- **PII in todo content** → The component uses the existing `sanitizeLine` utility.