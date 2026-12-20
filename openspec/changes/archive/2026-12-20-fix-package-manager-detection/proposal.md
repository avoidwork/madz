# Proposal

## Why

The `create-feature/references/install-dependencies.md` skill detects and installs dependencies for non-Node projects, but several of its commands reference binaries that are not installed in the madz container (node:26-slim), so the detection branches fail at runtime. When a Python, Ruby, Bun, or Gradle project is loaded, the install step must actually work.

## What Changes

- **Python branch (F1):** Replace `python` with `python3` (the container has `python3` at `/usr/bin/python3`, no `python`). The `python -m pip install -e .` and `python -m pytest` commands fail because `python` is absent and `pytest` is not installed. Use `python3 -m pip` and detect the test runner (or use `python3 -m unittest`/`python3 -m pytest` only if present).
- **Gemfile branch (F2):** `bundle install` and `bundle exec rspec` fail — `bundle` is not in PATH (the bundler gem exists but no `bundle` bin is exposed) and `rspec` is not installed. Use the resolved bundler path or `ruby -S bundle`, and detect the test runner.
- **Bun branch (F3):** `bun install`/`bun test`/`bun start` fail — `bun` is not installed in the container. Either install bun or note it as unavailable. Also affects `update-semver/SKILL.md` Step 7, which detects bun from `bun.lockb`/`bun.lock` and runs `"$PKG_MANAGER" install`.
- **Gradle branch (F4):** `./gradlew test`/`./gradlew run` assume a `gradlew` wrapper exists. The container installs `gradle` globally (`/usr/bin/gradle`) but projects may not ship a wrapper. Use `gradle` when no `gradlew` is present.

## Capabilities

### New Capabilities

None. This is a pure tooling/docs change to skill reference files (`.skills/`); no application runtime behavior changes.

### Modified Capabilities

None. No spec-level behavior changes.

## Impact

- `.skills/create-feature/references/install-dependencies.md`
- `.skills/update-semver/SKILL.md`

## Non-goals

- Changes to the npm/pnpm/yarn/cargo/go detection branches (they work correctly).
- Changes to the madz application source code (`src/`).
