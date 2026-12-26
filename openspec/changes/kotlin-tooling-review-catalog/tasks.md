# Tasks

## 1. Dockerfile tooling

- [ ] 1.1 Add a download block that fetches the Kotlin compiler and installs it to /usr/local/bin, and verify `kotlinc` is available on PATH
- [ ] 1.2 Add `RUN kotlinc -version` after the Ruby assertion and verify the line exists after the Ruby assertion

## 2. Kotlin rule catalog

- [ ] 2.1 Create `.skills/review-code/references/kotlin.md` with rules covering null safety violations (platform types, `!!` abuse), coroutine misuse (GlobalScope, missing structured concurrency), data class pitfalls (mutable properties, equals/hashCode), and Java interop hazards, and verify the file exists with the required rule table
- [ ] 2.2 Add a Structural Rules section and a Best Practices section to `.skills/review-code/references/kotlin.md` and verify both sections are present

## 3. Review-code skill registration

- [ ] 3.1 Add a Kotlin row to the Language Support table in `.skills/review-code/SKILL.md` (extensions `.kt`, `.kts`, catalog `references/kotlin.md`) and verify the row is present
- [ ] 3.2 Update the frontmatter description and compatibility lines in `.skills/review-code/SKILL.md` to include Kotlin and verify both mention Kotlin

## 4. Fixture tests

- [ ] 4.1 Add Kotlin fixture files with known defects under `tests/fixtures/` and verify the files exist
- [ ] 4.2 Add a test that loads the Kotlin rule catalog and verifies it produces correct findings against the fixture files, and verify the test passes

## 5. Verification

- [ ] 5.1 Run `npm run test`, `npm run lint`, and `npm run coverage` and verify all three pass with no regressions

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
