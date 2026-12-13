# Tasks

## 1. Shared hook

- [x] 1.1 Create `src/tui/useMarkdownEntries.js` exporting `useMarkdownEntries(dir, transform)` handling the cancelled flag, readdir failure fallback, .md filter, and stat/readFile/parseFrontmatter loop, and verify the new hook tests pass

## 2. Refactor panels

- [x] 2.1 Refactor `src/tui/memoryPanel.js` to use `useMarkdownEntries` and verify memoryPanel tests pass
- [x] 2.2 Refactor `src/tui/sessionsPanel.js` to use `useMarkdownEntries` and verify sessionsPanel tests pass

## 3. Verification

- [x] 3.1 Run the relevant TUI test suite and lint, and verify all pass
