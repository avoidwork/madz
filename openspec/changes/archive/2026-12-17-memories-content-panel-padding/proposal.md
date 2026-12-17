# Proposal

## Why

The memories content panel on the right side of the TUI renders its content flush against the single-line border, because the detail viewer container Box applies `marginY: 1` but no `paddingX` or `paddingY`. Content should have breathing room from the panel edges.

## What Changes

- Add `paddingX: 1, paddingY: 1` to the detail viewer container Box in `src/tui/memoryPanel.js` (the `detailElement` Box at line 164-165).
- Leave the frontmatter sub-box and the body sub-box without their own padding, to avoid double-spacing the frontmatter (whose Text lines are already space-prefixed).
- Preserve the existing `marginBottom: 1` on the frontmatter box as the intended separation between frontmatter and body.
- Add a unit test asserting the detail viewer Box receives `paddingX: 1` and `paddingY: 1`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `tui-memory-panel`: Add a requirement that the detail viewer container Box applies `paddingX: 1` and `paddingY: 1` so rendered content is inset from the border.

## Impact

- `src/tui/memoryPanel.js` — the `detailElement` Box props.
- `tests/unit/tui/memoryPanel.test.js` — new assertion for the detail viewer padding.
- Pure layout change; no auth, input handling, file I/O, or security impact.

## Non-goals

- No change to the list element (left side `SelectInput`).
- No change to the frontmatter or body sub-box padding.
- No change to the `marginBottom: 1` separation between frontmatter and body.
