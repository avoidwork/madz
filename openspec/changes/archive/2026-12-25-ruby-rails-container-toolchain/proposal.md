# Proposal

## Why

madz is a software factory: it builds and audits software across multiple languages and stacks, not just its own Node.js internals. The `review-code` skill already audits Ruby, but the container image has no Bundler, no Rails, and none of the native-gem build libraries that Rails' dependencies require to compile. A Ruby or Rails project landing in the factory's path therefore cannot be built, bundled, or run — a gap between what the factory can audit and what it can build.

## What Changes

- Extend the runtime image's apt install with the native-gem build libraries Rails depends on (`libsqlite3-dev`, `libyaml-dev`, `zlib1g-dev`, `pkg-config`).
- Add a pinned `gem install` layer that bakes Bundler and Rails into the image for reproducibility.
- Add a build-time assertion that fails the image build if `ruby`, `bundle`, or `rails` is missing or errors, mirroring the existing `stat -c '%U'` ownership assertion pattern.

## Capabilities

### New Capabilities
- `container-ruby-toolchain`: The container image provides a functional Ruby toolchain — interpreter, Bundler, Rails, and the native-gem build libraries — verified at build time so the software factory can build, run, and test Ruby and Rails projects.

### Modified Capabilities
<!-- None. This change adds a new container capability; no existing spec's requirements change. -->

## Impact

- **`Dockerfile`** — the only file changed. Three edits: apt line extension (line 23), a new pinned `gem install` layer, and a new build-time assertion.
- **Image size** — modest growth from four dev-header packages and two gems.
- **No JavaScript source changes** — the existing `npm run test` / `lint` / `coverage` suite is unaffected but must still pass to confirm no regressions.
- **Supply chain** — gem versions are pinned for deterministic, auditable builds.

## Non-goals

- PostgreSQL support (`libpq-dev` / `pg` gem) — the default Rails database is SQLite.
- rbenv/ruby-build version management — the Debian-shipped Ruby (3.3.x) satisfies Rails 8.x's Ruby 3.2+ requirement.
- A CI job running a full `rails new` + `rails test` round-trip — deferred to a follow-up; the image build gets a fast version-check assertion instead.
- Any JavaScript source changes.
