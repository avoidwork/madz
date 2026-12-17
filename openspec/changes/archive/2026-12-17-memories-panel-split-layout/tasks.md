# Tasks

## 1. Restructure the Memory Panel Layout

- [x] 1.1 In `src/tui/memoryPanel.js`, add a `wide` gate using `useWindowSize()` columns (`columns >= 80`) and restructure the render to place the `SelectInput` list on the left and the bordered detail viewer on the right in a `flexDirection: "row"` Box with `gap: 1` when wide, falling back to the current stacked layout otherwise. Verify the panel renders the split on wide terminals and the stacked layout on narrow terminals.
- [x] 1.2 Preserve the existing `SelectInput` items, `isFocused`, `onHighlight`/`onSelect` (both calling `loadDetail`), and the Escape-to-return `useInput` handler unchanged. Verify selecting a memory still updates the detail viewer and Escape still returns to conversation.
- [x] 1.3 Keep the detail viewer as a bordered Box (`borderStyle: "single"`, `borderColor: "gray"`) rendering frontmatter + body via `MarkdownText`, and adjust the list `limit` so the list fits the left column. Verify the bordered render area shows the selected memory's content.

## 2. Tests and Verification

- [x] 2.1 Create `tests/unit/tui/memoryPanel.test.js` covering the split layout (list on left, bordered render on right) on wide terminals and the stacked fallback on narrow terminals. Verify the new test passes.
- [x] 2.2 Run `npm run lint` and the memory panel test to confirm no regressions. Verify lint passes and the test suite passes.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
