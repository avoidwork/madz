# Design

## Context

See proposal.md - Why. The TUI views under `src/tui/` each render their content inside an Ink `Box` container that carries a 1px horizontal padding gutter (`paddingX: 1`, or `padding: 1` which implies both axes). This change removes that horizontal gutter uniformly so all views render with 0 side padding, matching the intent of PR 2546.

## Goals / Non-Goals

**Goals:**
- Remove the horizontal padding gutter from every TUI view container.
- Re-apply the PR 2546 removal to `inputArea.js`, `statusBar.js`, and `messageBubble.js`.
- Preserve vertical padding (`paddingY`) and all border/margin behavior.
- Update the status bar quote-truncation test width to reflect the reduced content width.

**Non-Goals:**
- No change to vertical padding, borders, or margins.
- No change to picker functional behavior or any non-padding layout logic.
- No new features or behavior changes beyond the padding removal.

## Decisions

- **Remove `paddingX: 1` from each container, keep `paddingY`.** The horizontal gutter is the only thing being removed; vertical spacing is preserved where it provides layout breathing room (e.g., `systemPanel.js` line 109 and `banner.js` line 80 keep `paddingY: 1`).
- **For `subagentsPanel.js`, remove `padding: 1` entirely.** `padding: 1` implies both X and Y padding; the issue explicitly lists these lines, so the vertical padding is removed there too. This matches the issue's stated intent.
- **Re-apply PR 2546 to the main layout components.** `inputArea.js`, `statusBar.js`, and `messageBubble.js` had their `paddingX: 1` removed by PR 2546 and reverted by PR 2547; this change restores that removal. `messageBubble.js` keeps its `paddingY: 1`.
- **Update the status bar quote-truncation test width from 40 to 30.** Removing the 1px horizontal padding on each side reduces the effective content width by 2 columns; PR 2546 made the same adjustment. The test asserts truncation with an ellipsis and a single line, which still holds at width 30.

## Risks / Trade-offs

- [Removing `padding: 1` from `subagentsPanel.js` also removes vertical padding] → This is the issue's explicit instruction; the empty-state and list containers lose vertical spacing but gain horizontal consistency. Verified against the issue body.
- [The quote-truncation test may fail if the reduced width changes truncation behavior] → The test only asserts an ellipsis is present and the output stays on a single line; both hold at width 30. Verified by running the test.
