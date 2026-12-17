# Proposal

## Why

The memories panel split layout renders the memory list and content viewer at equal 50/50 width. The list column is narrow and doesn't need half the screen; the content should get the majority. This change makes the list 1/3 and the content 2/3.

## What Changes

- In `src/tui/memoryPanel.js`, change the content render column's `flexGrow` from `1` to `2` in the `wide` render branch, keeping the list column at `flexGrow: 1`. This yields a 1/3 / 2/3 split.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `tui-memory-panel`: The split layout requirement changes so the memory list column is 1/3 and the content render column is 2/3 of the row.

## Impact

- `src/tui/memoryPanel.js` — the `wide` render branch column widths.
- No changes to the split gate, list behavior, or detail viewer content.

## Non-goals

- No changes to the split gate (`shouldUseSplitLayout`, `columns >= 80`).
- No changes to the narrow-terminal stacked fallback.
