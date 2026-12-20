# Design

## Context

See proposal.md - Why. The `create-feature/references/install-dependencies.md` skill detects and installs dependencies for non-Node projects, but several branches reference binaries absent from the madz container (node:26-slim). The `update-semver/SKILL.md` Step 7 has a parallel bun-detection issue.

## Goals / Non-Goals

**Goals:**
- Correct the Python, Gemfile, Bun, and Gradle detection branches in `install-dependencies.md` so they reference binaries actually present in the container.
- Correct the bun detection in `update-semver/SKILL.md` Step 7.
- Ensure test-runner detection does not assume pytest/rspec are installed.

**Non-Goals:**
- Changes to the npm/pnpm/yarn/cargo/go branches (they work correctly).
- Changes to the madz application source code (`src/`).

## Decisions

- **Python (F1):** Use `python3` instead of `python`. The container has `python3` at `/usr/bin/python3` and no `python`. For the test runner, detect availability rather than assuming pytest: use `python3 -m pytest` only if pytest is importable, otherwise fall back to `python3 -m unittest`. Install via `python3 -m pip install -e .` with a `requirements.txt` fallback.
- **Gemfile (F2):** `bundle` is not in PATH. Use `ruby -S bundle` to resolve the bundler bin, and detect the test runner (rspec if present, otherwise a Ruby default). Install via `ruby -S bundle install`.
- **Bun (F3):** `bun` is not installed in the container. Detect bun availability; if absent, note it as unavailable rather than invoking a non-existent binary. In `update-semver/SKILL.md` Step 7, guard the bun detection so it does not run `bun install` when bun is unavailable.
- **Gradle (F4):** Use `gradle` when no `gradlew` wrapper is present; fall back to `./gradlew` when the wrapper exists. The container installs `gradle` globally at `/usr/bin/gradle`.

## Risks / Trade-offs

- [Container binary set may change] → Detection guards on `command -v` where feasible so the skill degrades gracefully rather than failing hard.
- [Test runner detection adds complexity] → Keep the fallback chain simple (pytest → unittest for Python; rspec → default for Ruby) and document it.
