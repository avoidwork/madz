# Tasks

## 1. Converge index.js defaults

- [ ] 1.1 Import `DEFAULT_INCLUDE`, `DEFAULT_EXCLUDE`, and `getDefaultMaxFileSize` from `./src/vector/fileFilters.js` in `index.js` and verify the import resolves
- [ ] 1.2 Replace the hardcoded include/exclude/maxFileSize defaults in the `reindex` call in `index.js` with the canonical constants and verify the CLI vector indexing path uses the 9-entry exclude list

## 2. Converge indexCode.js defaults

- [ ] 2.1 Import `DEFAULT_INCLUDE`, `DEFAULT_EXCLUDE`, and `getDefaultMaxFileSize` from `../../vector/fileFilters.js` in `src/tools/code/indexCode.js` and verify the import resolves
- [ ] 2.2 Replace the hardcoded include/exclude/maxFileSize defaults in the `pool.run` call in `indexCode.js` with the canonical constants and verify the tool path uses the canonical defaults

## 3. Tests

- [ ] 3.1 Update/add tests asserting the canonical defaults are passed to the indexer and verify the test suite passes
- [ ] 3.2 Run `npm run test` and `npm run lint` and verify they pass with no regressions
