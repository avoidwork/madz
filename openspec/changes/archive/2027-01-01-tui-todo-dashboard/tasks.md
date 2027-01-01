# Tasks

## 1. Config Schema

- [x] 1.1 Add `todoDashboard: z.boolean().default(true)` to `TuiSchema` in `src/config/schemas/tui.js`. Verify: `node --test tests/unit/config/schemas/tui.test.js` passes.

## 2. Pure Rendering Logic

- [x] 2.1 Create `src/tui/todoRenderer.js` exporting `computeProgress(todos)` (returns `{ complete, total, percent }`) and `renderTodoItem(todo)` (returns a display string with status indicator). Verify: `node --test tests/unit/tui/todoRenderer.test.js` passes.

## 3. Unit Tests

- [x] 3.1 Create `tests/unit/tui/todoRenderer.test.js` covering: empty list, all complete, partial progress, status indicators for each state, overflow truncation. Verify: `node --test tests/unit/tui/todoRenderer.test.js` passes.

## 4. Lint and Verification

- [x] 4.1 Run `npm run lint` and `node --test tests/unit/tui/ tests/unit/config/schemas/`. Confirm no errors.