# Design

## Context

See proposal.md — Why. The renderer's entry point is `parseMarkdownWithLinks` in `src/tui/markdownText.js`: it sanitizes input, checks an LRU cache, then calls `marked.parse`. The renderer's list path (`TerminalRenderer.list`/`listitem`) is already correct for normally-indented nested lists; the problem is `marked`'s tokenization of content indented 4+ spaces, which it classifies as a code block and renders verbatim — preserving any blank lines in the source.

## Goals / Non-Goals

**Goals:**
- Normalize list-shaped code blocks (all non-blank lines are list items, min indent ≥ 4 spaces) into proper lists before parsing.
- Preserve genuine code blocks and mixed content untouched.
- Keep the change pure and testable.

**Non-Goals:**
- No changes to the streaming path, prompt templates, or skills.
- No change to how fenced code blocks or non-list indented content render.

## Decisions

**Decision: Normalize pre-parse, not post-render.**
The renderer's list path is correct; the defect is in `marked`'s tokenization. Fixing at the tokenization boundary (a pure function applied before `marked.parse`) leaves the renderer untouched and keeps the fix in one place. Alternative considered: post-process the rendered output to strip blank lines between list items — rejected because it would also strip legitimate blank lines in genuine code blocks and is fragile against ANSI styling.

**Decision: Qualify on min indent ≥ 4 AND every non-blank line list-shaped.**
`marked`'s code-block threshold is 4 spaces. Requiring all non-blank lines to match a list-item pattern (`* `, `- `, `N. `) ensures genuine code blocks (which contain non-list lines) are never touched. Alternative considered: de-indent any 4+-space block — rejected because it would corrupt real code blocks.

**Decision: Pure exported helper `deIndentListCodeBlock(text)`.**
Follows the module's existing pattern of exporting helpers (`generateTableRow`) for testability. The LRU cache keys on the normalized text so identical normalized inputs share entries.

## Risks / Trade-offs

- [A genuine code block whose every line looks like a list item gets de-indented] → Rare; the de-indented result is still readable list content. The alternative (blank lines between list items) is the bug being fixed.
- [Tabs are not normalized] → `marked`'s code-block threshold is space-based, so tab-indented content is not affected by this bug; left as-is.
- [Normalization runs before cache lookup] → Cache keys on normalized text, so behavior is consistent; no stale-entry risk.