# Design

## Context

See proposal.md - Why. The `detailElement` Box in `src/tui/memoryPanel.js` (line 164-165) applies `marginY: 1`, `borderStyle: "single"`, `borderColor: "gray"` but no `paddingX` or `paddingY`, so the frontmatter and MarkdownText body render flush against the single-line border.

## Goals / Non-Goals

**Goals:**

- Add `paddingX: 1, paddingY: 1` to the detail viewer container Box only.
- Keep the padding definition centralized on the container, not spread across sub-boxes.

**Non-Goals:**

- No padding on the frontmatter sub-box or the body sub-box.
- No change to the `marginBottom: 1` separation between frontmatter and body.
- No change to the list element (left side `SelectInput`).

## Decisions

- **Apply padding to the container Box only.** The frontmatter Text lines are already space-prefixed (`src/tui/memoryPanel.js:174`), so adding padding to the frontmatter sub-box would double-space it. Centralizing padding on the container keeps the layout definition in one place.
  - *Alternative considered:* adding `paddingX`/`paddingY` to each sub-box — rejected because it double-spaces the frontmatter and scatters the layout definition.
- **Preserve `marginBottom: 1` on the frontmatter box.** This is the intended separation between frontmatter and body and must not be removed.
- **Follow the existing convention** in `src/tui/banner.js:80` and `src/tui/messageBubble.js`, which use `paddingX: 1, paddingY: 1` on their content containers.

## Risks / Trade-offs

- [Double-spacing the frontmatter] → Mitigated by adding padding only to the container, not the frontmatter sub-box.
- [Layout regression in the bordered area] → Mitigated by a unit test asserting the container Box receives `paddingX: 1` and `paddingY: 1`.
