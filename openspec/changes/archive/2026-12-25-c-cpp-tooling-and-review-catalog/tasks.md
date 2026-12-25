# Tasks

## 1. Container C/C++ toolchain

- [ ] 1.1 Append `clang clang-format clang-tidy cppcheck` to the runtime stage's `apt-get install -y` line in `Dockerfile` (line 23) and verify the four packages appear in that single install layer with the existing `rm -rf /var/lib/apt/lists/*` cleanup intact
- [ ] 1.2 Add a build-time assertion `RUN clang --version && clang-tidy --version && cppcheck --version` after the Ruby assertion (line 103) with a comment in the existing assertion style, and verify the line sits between the Ruby assertion and the first `COPY --from=builder`

## 2. C/C++ rule catalog

- [ ] 2.1 Create `.skills/review-code/references/c-cpp.md` following the `references/rust.md` structure — rule table (`ID | Category | Rule | Severity | Detection`), structural-rules section, best-practices section — covering hardcoded secrets, format-string vulnerabilities, unsafe string/buffer functions, use-after-free and double-free, unchecked `malloc`/`realloc`, resource leaks, integer overflow in allocation, and `system()`/`popen()` command injection, and verify every grep-detectable rule ships a concrete `grep -rnE` pattern and every structural rule ships all-must-hold criteria
- [ ] 2.2 Verify the catalog's severities follow the existing scheme (`SEC-` critical/high, `BUG-` high/medium, `PERF-` medium/low) and that the catalog states severity is never a judgment call

## 3. Register C/C++ in the review-code skill

- [ ] 3.1 Add a C/C++ row to the Language Support table in `.skills/review-code/SKILL.md` (lines 28-37) with extensions `.c`, `.h`, `.cpp`, `.hpp`, `.cc`, `.cxx`, `.hxx` pointing at `references/c-cpp.md`, and verify the row's catalog path resolves to a file that exists
- [ ] 3.2 Update the frontmatter `description` and `compatibility` lines to list C/C++ among the supported languages and bump `metadata.version` (minor), and verify the frontmatter parses and the version is higher than 2.6.0

## 4. Fixture tests

- [ ] 4.1 Add C/C++ fixture files with known defects under `tests/fixtures/` (one defect per rule, plus a defect-free fixture) and verify each fixture file is present and contains the intended defect
- [ ] 4.2 Add a test that runs the catalog's detection patterns against the fixtures and asserts the expected rule IDs fire, and verify a defect-free fixture produces no findings
- [ ] 4.3 Run `npm run test`, `npm run lint`, and `npm run coverage` and verify no regressions

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.