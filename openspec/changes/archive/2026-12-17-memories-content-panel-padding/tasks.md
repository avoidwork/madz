# Tasks

## 1. Implementation

- [x] 1.1 Add `paddingX: 1, paddingY: 1` to the detail viewer container Box in `src/tui/memoryPanel.js` (the `detailElement` Box at line 164-165), preserving `marginY: 1`, `borderStyle: "single"`, `borderColor: "gray"`, and leaving the frontmatter and body sub-boxes without their own padding. Verify the container Box props include `paddingX: 1` and `paddingY: 1` and the frontmatter box retains `marginBottom: 1`.
- [x] 1.2 Add a unit test in `tests/unit/tui/memoryPanel.test.js` asserting the detail viewer Box receives `paddingX: 1` and `paddingY: 1`, rendering the panel with a selected entry and detail content so the `detailElement` Box is produced. Verify the test passes via `node --test tests/unit/tui/memoryPanel.test.js`.

## 2. Verification

- [x] 2.1 Run the scoped unit test and lint and confirm they pass: `node --test tests/unit/tui/memoryPanel.test.js` and `npm run lint`.
