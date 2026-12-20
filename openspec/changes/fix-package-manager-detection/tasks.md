# Tasks

## 1. Fix install-dependencies.md detection branches

- [x] 1.1 Fix the Python branch to use `python3` instead of `python` and detect the test runner (pytest if importable, else unittest); verify the branch references `python3 -m pip` and does not assume pytest is installed
- [x] 1.2 Fix the Gemfile branch to use a resolvable bundler invocation (`ruby -S bundle`) and detect the test runner (rspec if present, else a Ruby default); verify the branch no longer assumes `bundle` is in PATH or rspec is installed
- [x] 1.3 Fix the Bun branch to detect bun availability and note it as unavailable rather than invoking a non-existent binary; verify the branch does not unconditionally run `bun install`
- [x] 1.4 Fix the Gradle branch to use `gradle` when no `gradlew` wrapper is present, falling back to `./gradlew` when the wrapper exists; verify the branch handles both cases

## 2. Fix update-semver/SKILL.md Step 7

- [x] 2.1 Correct the bun detection in `update-semver/SKILL.md` Step 7 so it does not run `bun install` when bun is unavailable; verify the detection guards on bun availability

## 3. Verify

- [x] 3.1 Verify the edited `install-dependencies.md` and `update-semver/SKILL.md` render correctly and the detection branches are internally consistent; verify by reading the final files
