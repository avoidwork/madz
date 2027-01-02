# Tasks

## 1. Config Schema

- [x] 1.1 Add `autoIndexOnSelect: z.boolean().default(false)` to `VectorConfigSchema` in `src/config/schemas/vector.js` and verify the schema parses with the new field via a unit test

## 2. Shared Resolver

- [x] 2.1 Create `src/vector/reindexProject.js` exporting `reindexActiveProject({ projectPath, force })` that resolves each `vector.projects[name].rootDir` against `config.cwd`, matches the provided path, and calls `indexCodeImpl({ action: "index", project: name, force })`, and verify with unit tests covering match, no-match, and force
- [x] 2.2 Add JSDoc to the public resolver function and verify the module imports cleanly

## 3. Command Registration

- [x] 3.1 Register `/reindex` in `src/tui/commandParser.js` returning `{ action: "reindex" }` and honoring a `--force` arg, and verify with a unit test that parsing `/reindex` and `/reindex --force` returns the expected action
- [x] 3.2 Register `/reindex` in `src/tui/commandHelp.js` `COMMAND_GROUPS` and verify it appears in the help output

## 4. Command Dispatch

- [x] 4.1 Add a branch in `src/tui/conversationArea.js` `handleCommand` for `result.action === "reindex"` that calls `reindexActiveProject` with `_activeProject` and surfaces a status message, and verify the dispatch path with a unit test

## 5. Auto-Select Path

- [x] 5.1 In `src/tui/app.js` `handleSelectProject`, gate a call to `reindexActiveProject` on `config.vector.autoIndexOnSelect`, and verify with a unit test that selection triggers reindex only when the flag is enabled

## 6. Integration Verification

- [x] 6.1 Run the relevant unit tests and `npm run lint` in the worktree and verify they pass
