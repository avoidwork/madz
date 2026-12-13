# Tasks

## 1. Centralize helpers in common.js

- [ ] 1.1 Add `resolveBaseDir()` and `resolveFilePath()` exports to `src/tools/common.js`, importing `getProjectCwd` from `../../workspace/project.js` and `loadConfig` from `../../config/loader.js`; verify the module imports cleanly with `node -e "import('./src/tools/common.js')"`.
- [ ] 1.2 Add unit tests for `resolveBaseDir`/`resolveFilePath` to `tests/unit/tools/common.test.js` covering config.cwd fallback, active project cwd preference, omitted path, relative path resolution, and absolute path passthrough; verify `node --test tests/unit/tools/common.test.js` passes.

## 2. Update tool modules to import from common.js

- [ ] 2.1 Update `src/tools/archive/index.js` to import `resolveBaseDir` from `../common.js` and remove its local definition; verify the module imports cleanly.
- [ ] 2.2 Update `src/tools/diagram/index.js` to import `resolveBaseDir` from `../common.js` and remove its local definition; verify the module imports cleanly.
- [ ] 2.3 Update `src/tools/discovery/index.js` to import `resolveBaseDir`/`resolveFilePath` from `../common.js`, remove its local definitions, and re-export both; verify the module imports cleanly.
- [ ] 2.4 Update `src/tools/file/index.js` to import `resolveBaseDir`/`resolveFilePath` from `../common.js`, remove its local definitions, and re-export both; verify the module imports cleanly.

## 3. Verify full suite

- [ ] 3.1 Run the full test suite (`npm run test`) and confirm all tests pass with no regressions.
