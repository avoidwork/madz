# Tasks

## 1. Replace parser

- [ ] 1.1 Remove the private `parseEntryContent()` function from `src/tools/memory/index.js` and import `parseFrontmatter` from `../../memory/reader.js`; verify `parseEntryContent` no longer appears in the file
- [ ] 1.2 Update the `loadEntry` call site to read the body from `content` (not `body`) and read `createdDate`/`updatedDate` from the frontmatter (camelCase); verify `npm run test` passes for the memory tool
- [ ] 1.3 Update the `list` action call site to read the body from `content` and read `createdDate`/`updatedDate` from the frontmatter (camelCase); verify the memory tool list tests pass

## 2. Tests

- [ ] 2.1 Add test coverage in `tests/unit/tools_memory.test.js` for quoted frontmatter values and multi-line bodies parsed through the shared parser; verify the new tests pass

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
