# Design

## Context

See proposal.md - Why. The `restrictedProcess` tool builds a bubblewrap argument list in `buildBwrapArgs()` in `src/tools/restrictedProcess/index.js`. The `--dev /dev` flag (lines 141-142) creates a minimal devtmpfs whose device-node set varies by bwrap version and host `/dev` contents, so `/dev/urandom` is not reliably available to sandboxed commands.

## Goals / Non-Goals

**Goals:**
- Guarantee `/dev/urandom` is readable inside the sandbox.
- Preserve existing device access (`/dev/null`, `/dev/zero`, `/dev/tty`).
- Keep the sandbox read-only isolation intact.

**Non-Goals:**
- No change to `config.yaml` `sandbox.paths` (path-validation layer, not bwrap mount namespace).
- No change to seccomp, prlimit, or Landlock layers.
- No writable host `/dev` bind.

## Decisions

**Decision: Add an explicit `--ro-bind /dev/urandom /dev/urandom` to the bwrap argument list.**

Rationale: This guarantees `/dev/urandom` is present regardless of what `--dev` produces. It is additive and does not weaken isolation.

Alternatives considered:
- **Bind the host `/dev` read-only wholesale** (`--ro-bind /dev /dev`): rejected because it would expose device nodes the sandbox should not see, and would conflict with the `--dev /dev` flag's purpose of providing a minimal device set.
- **Rely on `--dev /dev` alone**: rejected because device-node presence is not guaranteed across bwrap versions and host `/dev` contents.

The bind is placed immediately after the `--dev /dev` block, following the established pattern of prior related work (PR #2655 "bind /dev writable", PR #2651 "allow /dev/null access").

## Risks / Trade-offs

- [`--ro-bind` fails if the source path does not exist] → `/dev/urandom` is a standard Linux device always present on the host; no risk in practice.
- [Binding a single device node is less general than binding all of `/dev`] → acceptable; `/dev/urandom` is the specific device required by the issue, and the `--dev` flag already provides the standard nodes.

## Migration Plan

No migration. The change is a single additive bwrap flag; rollback is reverting the one-line addition.

## Open Questions

None.
