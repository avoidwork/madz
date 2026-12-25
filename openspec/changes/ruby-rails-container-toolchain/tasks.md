# Tasks

## 1. Native gem build dependencies

- [x] 1.1 Extend the `apt-get install` line in `Dockerfile` (line 23) with `libsqlite3-dev libyaml-dev zlib1g-dev pkg-config`, keeping the existing `rm -rf /var/lib/apt/lists/*` cleanup. Verify: the four packages appear in the apt line and `docker build` syntax is valid (`docker build --check` or a dry-run parse).

## 2. Pinned Bundler and Rails install

- [x] 2.1 Add a `RUN gem install bundler:<pinned> rails:<pinned> --no-document` layer after the apt step and before the `chown -R madz:node` step, with exact pinned versions chosen from the current stable Bundler 2.x / Rails 8.x lines. Verify: the layer is present in the Dockerfile and the pinned versions are explicit (no floating `latest`).

## 3. Build-time toolchain assertion

- [x] 3.1 Add a `RUN` assertion mirroring the existing `stat -c '%U'` pattern (line 93) that fails the build if `ruby --version`, `bundle --version`, or `rails --version` is missing or errors. Verify: the assertion is present and fails loudly when a tool is absent (testable by temporarily removing a gem in a scratch build).

## 4. Verification

- [x] 4.1 Run `npm run test`, `npm run lint`, and `npm run coverage` in the worktree to confirm the Dockerfile-only change introduces no regressions in the existing suite. Verify: all three commands exit clean.

## Workflow follow-up

- Archive the OpenSpec change after implementation and audit pass.
- Document the deferred CI round-trip (`rails new` + `rails test`) as a follow-up in the PR description.
