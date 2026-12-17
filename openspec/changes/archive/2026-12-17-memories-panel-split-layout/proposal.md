# Proposal

## Why

The memories panel currently stacks the memory list above a bordered detail viewer in a single column, wasting horizontal space and crowding long memory content. A side-by-side split — list on the left, bordered content render on the right — matches the system panel's layout and gives memory content room to breathe while keeping the list navigable.

## What Changes

- Restructure `src/tui/memoryPanel.js` to render the memory list (`SelectInput`) on the left and the bordered detail viewer on the right within a single `flexDirection: "row"` Box.
- Gate the split layout on terminal width (`columns >= 80`), falling back to the current stacked layout on narrow terminals.
- Preserve the existing `SelectInput` items, `isFocused`, `onHighlight`/`onSelect` (both call `loadDetail`), and the Escape-to-return `useInput` handler.
- Adjust the list `limit` so the list fits the left column; the detail viewer flexes to fill the remaining width.

## Capabilities

### New Capabilities

- `tui-memory-panel`: The TUI memories panel that lists canonical user memories and renders the selected memory's content. This change introduces the split layout (list left, bordered content render right) gated on terminal width.

### Modified Capabilities

None. No existing spec-level behavior changes.

## Impact

- `src/tui/memoryPanel.js` — the panel to restructure.
- `src/tui/systemPanel.js` — reference for the split layout pattern (`flexDirection: "row"` Box with `gap: 1`, `wide` gate on `columns >= 80`).
- New test `tests/unit/tui/memoryPanel.test.js` covering the split layout and the narrow-terminal fallback.

## Non-goals

- No changes to memory data loading, filtering, or the `useMarkdownEntries` hook.
- No changes to other panels.
- No changes to the system panel itself.
