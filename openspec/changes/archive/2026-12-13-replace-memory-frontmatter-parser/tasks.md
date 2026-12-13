# Tasks

## 1. Replace parser

- [x] 1.1 Replace `parseEntryContent()` in `src/tools/memory/index.js` with `parseFrontmatter()` from `src/memory/reader.js`, update the two call sites to use camelCase keys (`createdDate`/`updatedDate`) and `.content`, and remove the hand-rolled parser

## 2. Verification

- [x] 2.1 Run the memory tool test suite and lint, and verify all pass; add a case for quoted values and multi-line bodies through the shared parser
