# Proposal

## Why

The main TUI layout was intended to render with 0 side padding so content spans the full terminal width. PR 2546 applied this to the conversation panel, status bar, and input panel, but the change was reverted (PR 2547) and the other views were never included. The result is inconsistent: the main conversation view has padding while the subagents, sessions, memory, skills, projects, settings, and system views all still carry a 1px horizontal gutter. This change removes the 1px horizontal padding gutter from every TUI view so all views render with 0 side padding for consistency.

## What Changes

- Remove `paddingX: 1` (and `padding: 1` where it implies horizontal padding) from every TUI view container under `src/tui/`.
- Re-apply the PR 2546 removal to `src/tui/inputArea.js`, `src/tui/statusBar.js`, and `src/tui/messageBubble.js` (currently reverted).
- Preserve `paddingY` where it provides vertical spacing, and keep all border/margin behavior intact.
- Update the status bar quote-truncation test width in `tests/unit/tui/statusBar.test.js` from 40 to 30, as PR 2546 did.

## Capabilities

### New Capabilities

None. This is a pure visual refactor with no durable spec-level behavior change.

### Modified Capabilities

None. No spec-level requirements change; the padding is cosmetic.

## Non-goals

- No change to vertical padding (`paddingY`), borders, or margins.
- No change to the pickers' functional behavior or any non-padding layout logic.
- No new features or behavior changes beyond the padding removal.

## Impact

- `src/tui/subagentsPanel.js`, `sessionsPanel.js`, `memoryPanel.js`, `skillsPanel.js`, `projectsPanel.js`, `settingsPanel.js`, `systemPanel.js`, `banner.js`, `onboardingPanel.js`, `inputArea.js`, `statusBar.js`, `messageBubble.js`
- `tests/unit/tui/statusBar.test.js`
