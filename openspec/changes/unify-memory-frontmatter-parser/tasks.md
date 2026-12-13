# Tasks

## 1. Refactor memory tool to use shared parser

- [ ] 1.1 Import `parseFrontmatter` from `../../memory/reader.js` in `src/tools/memory/index.js` and remove the `parseEntryContent()` function; verify no references to `parseEntryContent` remain via `grep -rn parseEntryContent src/`
- [ ] 1.2 Update the `loadEntry()` call site to destructure `{ frontmatter, content: body }` from `parseFrontmatter()` and read `frontmatter.createdDate` / `frontmatter.updatedDate`; verify `npm run test` passes the memory read tests
- [ ] 1.3 Update the `list` action call site to destructure `{ frontmatter, content: body }` from `parseFrontmatter()` and read `frontmatter.createdDate` / `frontmatter.updatedDate`; verify `npm run test` passes the memory list tests

## 2. Tests

- [ ] 2.1 Add a round-trip test in `tests/unit/tools_memory.test.js` asserting an entry written by the tool is read identically by `parseFrontmatter` (createdDate/updatedDate preserved); verify the test passes
- [ ] 2.2 Add tests for quoted values, multi-line bodies, and a file without frontmatter in `tests/unit/tools_memory.test.js`; verify the tests pass

## 3. Verification

- [ ] 3.1 Run `npm run lint` and verify it passes
- [ ] 3.2 Run `npm run test` and verify all tests pass
- [ ] 3.3 Run `npm start` with a timeout and verify the application starts without crashing

## Workflow follow-up

- Archive the change after implementation is complete.
- Update the PR title and description.
- Post audit results as a PR comment.
