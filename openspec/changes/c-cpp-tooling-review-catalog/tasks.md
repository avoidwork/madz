# Tasks

## 1. Dockerfile tooling

- [ ] 1.1 Append `clang clang-format clang-tidy cppcheck` to the apt-get install line at Dockerfile line 23 and verify the line contains the four packages
- [ ] 1.2 Add `RUN clang --version && clang-tidy --version && cppcheck --version` after the Ruby assertion and verify the line exists after the Ruby assertion

## 2. C/C++ rule catalog

- [ ] 2.1 Create `.skills/review-code/references/c-cpp.md` with rules covering memory safety (buffer overflow, use-after-free, double-free), undefined behavior, resource leaks, integer overflow, format string vulnerabilities, and common CWE classes, and verify the file exists with the required rule table
- [ ] 2.2 Add a Structural Rules section and a Best Practices section to `.skills/review-code/references/c-cpp.md` and verify both sections are present

## 3. Review-code skill registration

- [ ] 3.1 Add a C/C++ row to the Language Support table in `.skills/review-code/SKILL.md` (extensions `.c`, `.h`, `.cpp`, `.hpp`, `.cc`, `.cxx`, `.hxx`, catalog `references/c-cpp.md`) and verify the row is present
- [ ] 3.2 Update the frontmatter description and compatibility lines in `.skills/review-code/SKILL.md` to include C/C++ and verify both mention C/C++

## 4. Fixture tests

- [ ] 4.1 Add C/C++ fixture files with known defects under `tests/fixtures/` and verify the files exist
- [ ] 4.2 Add a test that loads the C/C++ rule catalog and verifies it produces correct findings against the fixture files, and verify the test passes

## 5. Verification

- [ ] 5.1 Run `npm run test`, `npm run lint`, and `npm run coverage` and verify all three pass with no regressions

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
