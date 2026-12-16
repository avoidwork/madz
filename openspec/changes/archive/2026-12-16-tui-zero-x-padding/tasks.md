# Tasks

## 1. Remove horizontal padding from secondary TUI views

- [x] 1.1 Remove `padding: 1` from the empty-state and list containers in `src/tui/subagentsPanel.js` and verify no `padding: 1` remains in the file
- [x] 1.2 Remove `paddingX: 1` from the loading, error, empty, and list containers in `src/tui/sessionsPanel.js` and verify no `paddingX: 1` remains in the file
- [x] 1.3 Remove `paddingX: 1` from the loading, error, empty, list, and detail-body containers in `src/tui/memoryPanel.js` and verify no `paddingX: 1` remains in the file
- [x] 1.4 Remove `paddingX: 1` from the empty and list containers in `src/tui/skillsPanel.js` and verify no `paddingX: 1` remains in the file
- [x] 1.5 Remove `paddingX: 1` from the loading, empty, and list containers in `src/tui/projectsPanel.js` and verify no `paddingX: 1` remains in the file
- [x] 1.6 Remove `paddingX: 1` from the no-config and list containers in `src/tui/settingsPanel.js` and verify no `paddingX: 1` remains in the file
- [x] 1.7 Remove `paddingX: 1` from the section wrapper, loading, and main containers in `src/tui/systemPanel.js` (preserving `paddingY: 1` on the section wrapper) and verify no `paddingX: 1` remains in the file
- [x] 1.8 Remove `paddingX: 1` from `src/tui/banner.js` (preserving `paddingY: 1`) and verify no `paddingX: 1` remains in the file
- [x] 1.9 Remove `paddingX: 1` from `src/tui/onboardingPanel.js` and verify no `paddingX: 1` remains in the file

## 2. Re-apply PR 2546 removal to main layout components

- [x] 2.1 Remove `paddingX: 1` from `src/tui/inputArea.js` and verify no `paddingX: 1` remains in the file
- [x] 2.2 Remove `paddingX: 1` from `src/tui/statusBar.js` and verify no `paddingX: 1` remains in the file
- [x] 2.3 Remove `paddingX: 1` from `src/tui/messageBubble.js` (preserving `paddingY: 1`) and verify no `paddingX: 1` remains in the file

## 3. Update tests

- [x] 3.1 Update the status bar quote-truncation test width from 40 to 30 in `tests/unit/tui/statusBar.test.js` and verify the status bar test suite passes

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
