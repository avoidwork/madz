# Design

## Context

See proposal.md — Why. The container image (`Dockerfile`, base `node:26-slim`, Debian) already installs a Debian-shipped Ruby (3.3.x) and `build-essential`, but lacks Bundler, Rails, and the native-gem build libraries. The change is confined to the `Dockerfile`; no JavaScript source is modified.

## Goals / Non-Goals

**Goals:**
- Make the container's Ruby build capability match its Ruby audit coverage.
- Keep the image build deterministic and auditable (pinned gem versions).
- Catch a broken toolchain at build time, not at first use.

**Non-Goals:**
- PostgreSQL support, rbenv/ruby-build version management, a full `rails new` + `rails test` CI round-trip, any JS source changes (all per proposal.md — Non-goals).

## Decisions

### Decision 1: Extend the existing apt line rather than add a new layer

The four native-gem build libraries (`libsqlite3-dev`, `libyaml-dev`, `zlib1g-dev`, `pkg-config`) are appended to the existing `apt-get install` line (line 23) instead of a new `RUN` layer.

**Rationale:** The existing line already ends with `rm -rf /var/lib/apt/lists/*`, so adding packages there keeps the apt cache clean and avoids a second apt layer (smaller image, fewer layers). A separate layer would duplicate the `apt-get update` and cache-cleanup boilerplate.

**Alternatives considered:** A dedicated `RUN apt-get install ...` layer — rejected for the cache/layer overhead above.

### Decision 2: Pinned `gem install` layer placed before the `chown` step

A `RUN gem install bundler:<version> rails:<version> --no-document` layer is added after the apt step and before the `chown -R madz:node /app /home/madz` step.

**Rationale:** Pinning exact versions is a deliberate supply-chain decision (the issue's Security Considerations call out unpinned `gem install` as the main risk). `--no-document` keeps the layer small. Placing the layer before the `chown` keeps gem ownership consistent with the rest of the image; gems install system-wide as root and are readable by the madz user.

**Alternatives considered:** Unpinned `gem install rails` — rejected (supply-chain risk). A `Gemfile`-based `bundle install` — rejected; this is a toolchain install, not an application dependency set, so a global pinned `gem install` is the right shape.

### Decision 3: Build-time version-check assertion, not a full app round-trip

A `RUN` assertion mirroring the existing `RUN test "$(stat -c '%U' /home/madz/.npm)" = madz` pattern (line 93) fails the build if `ruby --version`, `bundle --version`, or `rails --version` is missing or errors.

**Rationale:** A version-check assertion is fast and catches the common failure (a tool absent from PATH or a broken install) at build time. A full `rails new` + `rails test` round-trip is too slow and heavy for an image build layer; it belongs in a separate CI job, documented as a follow-up.

**Alternatives considered:** A full `rails new` + `rails test` in the build — rejected (build time/size). No assertion — rejected (the issue explicitly calls for build-time verification).

### Decision 4: Debian-shipped Ruby, no version manager

The Debian-shipped Ruby (3.3.x) is used as-is; no rbenv/ruby-build or base-image swap.

**Rationale:** Debian's Ruby 3.3.x satisfies Rails 8.x's Ruby 3.2+ requirement, and the base image is already Debian-based. Introducing a version manager adds complexity and build time for no present requirement. rbenv/ruby-build is the documented escape hatch if a specific upstream Ruby version is ever needed.

**Alternatives considered:** rbenv/ruby-build — rejected (complexity, no present requirement). Base-image swap to a Ruby image — rejected (would lose the Node.js base the whole image depends on).

## Risks / Trade-offs

- **Image size growth** (four dev-header packages + two gems) → Mitigation: `--no-document` on the gem install; dev headers are small; the growth is modest and justified by the capability gained.
- **Version-check assertion does not catch a broken native-gem compile** → Mitigation: the apt libraries are installed in the same image, and a full round-trip is documented as a CI follow-up; the assertion catches the common "tool absent" failure.
- **Pinned gem versions go stale over time** → Mitigation: pins are a deliberate point-in-time choice; bumping them is a one-line Dockerfile change reviewed like any dependency bump.
- **Debian Ruby version tracks Debian, not upstream** → Mitigation: acceptable per Decision 4; the base image is Debian-pinned, so the Ruby version is reproducible across rebuilds of the same base.

## Migration Plan

No migration. This is an additive image change. Rollback is a revert of the three Dockerfile edits. The existing JS test/lint/coverage suite is unaffected and must still pass to confirm no regressions.
