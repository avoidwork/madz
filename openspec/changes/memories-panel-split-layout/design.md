# Design

## Context

See proposal.md - Why. The memories panel (`src/tui/memoryPanel.js`) currently stacks the memory list above a bordered detail viewer in a single `flexDirection: "column"` Box. The system panel (`src/tui/systemPanel.js`) already demonstrates the split layout pattern we want to mirror.

## Goals / Non-Goals

**Goals:**

- Render the memory list on the left and the bordered detail viewer on the right on wide terminals.
- Fall back to the stacked layout on narrow terminals.
- Preserve all existing selection, highlight, and navigation behavior.

**Non-Goals:**

- No changes to memory data loading, filtering, or the `useMarkdownEntries` hook.
- No changes to other panels or the system panel.

## Decisions

- **Mirror the system panel's `wide` gate.** The system panel gates its two-column layout on `columns >= 80`. We apply the same gate so narrow terminals fall back to the stacked layout, avoiding layout breakage on small terminals. This keeps the two panels visually consistent.
- **Use a `flexDirection: "row"` Box with `gap: 1`.** This matches the system panel's split pattern. The list and detail viewer are wrapped in `flexGrow: 1` Boxes so they share the row evenly.
- **Keep the detail viewer as a bordered Box.** The existing detail viewer already uses `borderStyle: "single"` and `borderColor: "gray"`; we keep it so the content render area is visually distinct, consistent with the system panel's bordered sections.
- **Adjust the list `limit`.** The list height is bounded by `rows` minus the panel's own header/detail rows. On wide terminals the list shares the row with the detail viewer, so the `limit` stays bounded to the terminal height minus the header rows.

## Risks / Trade-offs

- [Narrow terminals] → The `wide` gate ensures the stacked fallback, so no layout breakage on small terminals.
- [List navigation] → The `SelectInput` remains focused and navigable in the left column; its `isFocused` and `onHighlight`/`onSelect` handlers are unchanged.
- [Test coverage] → No existing test references `MemoryPanel`; a new test covers the split layout and the narrow fallback.
