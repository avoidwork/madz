# Tasks

## 1. Add JSDoc to exported tool symbols

- [ ] 1.1 Add JSDoc block immediately preceding `findFreeSlots` in `src/tools/calendar/index.js` and verify the block is directly above the export
- [ ] 1.2 Reposition the `parseFormula` JSDoc in `src/tools/spreadsheet/formulaParser.js` to directly precede the function and verify it is above the function, not the import
- [ ] 1.3 Add JSDoc block immediately preceding the `config` tool in `src/tools/config/index.js` and verify placement
- [ ] 1.4 Add JSDoc block immediately preceding the `code` tool in `src/tools/code/code.js` and verify placement
- [ ] 1.5 Add JSDoc block immediately preceding `buildToolConfig` in `src/tools/index.js` and verify placement
- [ ] 1.6 Add JSDoc block immediately preceding the `image` tool in `src/tools/image/index.js` and verify placement
- [ ] 1.7 Add JSDoc block immediately preceding `DEFAULT_RATE_LIMIT` in `src/tools/api/rateLimiter.js` and verify placement
- [ ] 1.8 Add JSDoc block immediately preceding `processTracker` in `src/tools/process/index.js` and verify placement
- [ ] 1.9 Add JSDoc block immediately preceding `searchSchema` in `src/tools/session/search.js` and verify placement

## 2. Verification

- [ ] 2.1 Run lint and verify it passes with no new errors
- [ ] 2.2 Run the test suite and verify all tests pass
