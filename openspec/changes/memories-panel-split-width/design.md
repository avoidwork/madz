# Design

## Context

See proposal.md - Why. The memories panel (`src/tui/memoryPanel.js`) renders the memory list and content viewer side by side on wide terminals, both columns currently at `flexGrow: 1` (equal 50/50 split).

## Goals / Non-Goals

**Goals:**

- Make the memory list column 1/3 and the content render column 2/3 of the row.

**Non-Goals:**

- No changes to the split gate (`shouldUseSplitLayout`, `columns >= 80`).
- No changes to the narrow-terminal stacked fallback.
- No changes to the list or detail viewer content.

## Decisions

- **Adjust the flex weights.** In the `wide` render branch, change the detail viewer column's `flexGrow` from `1` to `2`, keeping the list at `flexGrow: 1`. This yields a 1/3 / 2/3 split. The `flexGrow` ratio 1:2 maps directly to 1/3 and 2/3 of the available row width.

## Risks / Trade-offs

- [Narrow terminals] → The stacked fallback is unchanged; the split only applies on wide terminals.
- [Column widths] → The 1:2 flex ratio gives the content the majority of the screen, as intended.
