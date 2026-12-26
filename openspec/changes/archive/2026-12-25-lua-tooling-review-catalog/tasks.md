# Tasks

## 1. Dockerfile tooling

- [x] 1.1 Append `lua5.4 luajit luarocks` to the apt-get install line at Dockerfile line 23 and add `RUN luarocks install luacheck` (luacheck is a LuaRocks module, not a Debian package); verify the line contains the three apt packages and the luacheck install step is present
- [x] 1.2 Add `RUN lua5.4 -v && luacheck --version` after the Ruby assertion and verify the line exists after the Ruby assertion

## 2. Lua rule catalog

- [x] 2.1 Create `.skills/review-code/references/lua.md` with rules covering global variable leaks, nil handling, coroutine misuse, string concatenation in hot paths, and shadowed variables, and verify the file exists with the required rule table
- [x] 2.2 Add a Structural Rules section and a Best Practices section to `.skills/review-code/references/lua.md` and verify both sections are present

## 3. Review-code skill registration

- [x] 3.1 Add a Lua row to the Language Support table in `.skills/review-code/SKILL.md` (extension `.lua`, catalog `references/lua.md`) and verify the row is present
- [x] 3.2 Update the frontmatter description and compatibility lines in `.skills/review-code/SKILL.md` to include Lua and verify both mention Lua

## 4. Fixture tests

- [x] 4.1 Add Lua fixture files with known defects under `tests/fixtures/` and verify the files exist
- [x] 4.2 Add a test that loads the Lua rule catalog and verifies it produces correct findings against the fixture files, and verify the test passes

## 5. Verification

- [x] 5.1 Run `npm run test`, `npm run lint`, and `npm run coverage` and verify all three pass with no regressions

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
