# Tasks

## 1. Picker listing includes directories

- [x] 1.1 Change the glob in `src/tui/filePicker.js` from `onlyFiles: true` to `onlyFiles: false` and append a trailing `/` to directory entries in the cached list (detect directories via `fs.promises.stat`); verify with a unit test that directories appear in the listing with the trailing `/` and that `EXCLUDED_DIRS` still prunes excluded directories.
- [x] 1.2 Add unit tests to `tests/unit/tui/filePicker.test.js` covering directory inclusion, trailing-`/` marker on directories only, and empty-directory listing; verify `npm run test` passes.

## 2. Directory selection preserves the separator

- [x] 2.1 Ensure the Enter handler inserts a selected directory path with its trailing `/` preserved via `replaceToken`; verify with a unit test that directory selection returns the correct path and that existing file-selection tests still pass.

## 3. Integration coverage

- [x] 3.1 Add an integration test in `tests/integration/` that drives the picker against a fixture directory tree (empty directories, symlinked directories) and confirms a selected directory is returned intact; verify the integration test passes.

## 4. Documentation

- [x] 4.1 Update `docs/FEATURES.md` (File Path Autocomplete section) and `docs/TUI_FLOWS.md` to describe directory support and the trailing `/` marker; verify the docs state directories are included and marked.

## 5. Verification

- [x] 5.1 Run `npm run test`, `npm run lint`, and `npm run coverage` and confirm no regressions; verify all three pass.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.