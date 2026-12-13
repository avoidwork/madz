# Tasks

## 1. Shared helpers

- [x] 1.1 Add exported `resolveBaseDir()` and `resolveFilePath(path)` to `src/tools/common.js` with exact existing semantics, and verify the existing file/discovery tests still pass

## 2. Refactor tools

- [x] 2.1 Update `src/tools/archive/index.js` to import `resolveBaseDir` from common.js and verify archive tests pass
- [x] 2.2 Update `src/tools/diagram/index.js` to import `resolveBaseDir` from common.js and verify diagram tests pass
- [x] 2.3 Update `src/tools/discovery/index.js` to import and re-export `resolveBaseDir`/`resolveFilePath` from common.js and verify discovery tests pass
- [x] 2.4 Update `src/tools/file/index.js` to import and re-export `resolveBaseDir`/`resolveFilePath` from common.js and verify file tests pass

## 3. Verification

- [x] 3.1 Run the relevant test suite (archive, diagram, discovery, file, common) and lint, and verify all pass
