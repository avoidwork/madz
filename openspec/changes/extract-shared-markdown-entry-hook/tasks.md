# Tasks

## 1. Shared Hook

- [ ] 1.1 Add `useMarkdownEntries(dir, transform)` to `src/tui/hooks.js` that owns the cancelled flag, `.md` filtering, `readdir` failure fallback (`{ entries: [], loading: false }`), and per-file error skipping, returning `{ entries, loading }`. Verify the hook module imports cleanly (`node -e "import('./src/tui/hooks.js')"`).

## 2. Refactor memoryPanel

- [ ] 2.1 Refactor `src/tui/memoryPanel.js` to use `useMarkdownEntries`, passing a transform that excludes ephemeral/system files and produces the memory entry (title, fileName, path, mtime, size, frontmatter), preserving the timestamp-descending sort. Remove now-unused imports (`readdir`, `readFile`, `stat`, `parseFrontmatter` if unused). Verify `npm run lint` passes on the file and no dead imports remain.

## 3. Refactor sessionsPanel

- [ ] 3.1 Refactor `src/tui/sessionsPanel.js` to use `useMarkdownEntries`, passing a transform that validates session IDs via `isValidSessionId` and synthesizes the topic from the first user message, preserving existing behavior. Remove now-unused imports. Verify `npm run lint` passes on the file and no dead imports remain.

## 4. Tests

- [ ] 4.1 Add `tests/unit/tui/useMarkdownEntries.test.js` covering: entries loaded from a fixture dir, missing dir yields empty list without throwing, cancellation on unmount prevents state updates, directory with no `.md` files yields empty list, and unreadable file mid-list is skipped. Verify `node --test tests/unit/tui/useMarkdownEntries.test.js` passes.

## 5. Verification

- [ ] 5.1 Run the full test suite (`npm run test`) and lint (`npm run lint`) and verify all pass, including the existing `tests/unit/tui/sessionsPanel.test.js`.
