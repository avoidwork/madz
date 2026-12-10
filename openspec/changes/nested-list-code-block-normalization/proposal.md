# Proposal

## Why

Nested lists in the TUI conversation panel can render with erroneously blank lines between sibling items. When model output contains list items indented 4+ spaces, `marked` parses them as a code block (its 4-space code-block threshold) and preserves blank lines verbatim, so blank lines appear between nested list items in the rendered bubble. This degrades the readability of structured reports (status updates, audits) that use nested lists.

## What Changes

- Add a pre-parse normalization step in `src/tui/markdownText.js` that detects list-shaped code blocks and de-indents them before `marked.parse`, so over-indented nested lists render as proper lists.
- Add regression tests in `tests/unit/markdownText.test.js` covering the 4+-space-indented nested list case and code-block preservation.

## Non-goals

- No changes to the streaming path (`coalesceSegments`, `committedContentRef`) — verified clean.
- No changes to prompt templates or skills — verified to use 2-space nesting.
- No change to how genuine code blocks (fenced or non-list indented content) render.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `markdown-rendering`: Add a requirement that list-shaped code blocks (content indented 4+ spaces where every non-blank line is a list item) are normalized to render as nested lists without spurious blank lines, while genuine code blocks are preserved.

## Impact

- `src/tui/markdownText.js` — new pure helper `deIndentListCodeBlock`, wired into `parseMarkdownWithLinks` before the cache lookup.
- `tests/unit/markdownText.test.js` — new regression tests.
- No API, dependency, or config changes.