# Tasks

## 1. Dockerfile tooling

- [ ] 1.1 Append `scala` to the apt-get install line at Dockerfile line 23 and verify the line contains the scala package
- [ ] 1.2 Add `RUN scala -version` after the Ruby assertion and verify the line exists after the Ruby assertion

## 2. Scala rule catalog

- [ ] 2.1 Create `.skills/review-code/references/scala.md` with rules covering Option handling (avoiding None dereference), pattern match exhaustiveness, implicit conversions, mutable state in concurrent code, and resource management (using blocks), and verify the file exists with the required rule table
- [ ] 2.2 Add a Structural Rules section and a Best Practices section to `.skills/review-code/references/scala.md` and verify both sections are present

## 3. Review-code skill registration

- [ ] 3.1 Add a Scala row to the Language Support table in `.skills/review-code/SKILL.md` (extensions `.scala`, `.sbt`, catalog `references/scala.md`) and verify the row is present
- [ ] 3.2 Update the frontmatter description and compatibility lines in `.skills/review-code/SKILL.md` to include Scala and verify both mention Scala

## 4. Fixture tests

- [ ] 4.1 Add Scala fixture files with known defects under `tests/fixtures/` and verify the files exist
- [ ] 4.2 Add a test that loads the Scala rule catalog and verifies it produces correct findings against the fixture files, and verify the test passes

## 5. Verification

- [ ] 5.1 Run `npm run test`, `npm run lint`, and `npm run coverage` and verify all three pass with no regressions

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
