# Design

## Context

See proposal.md - Why. The `restrictedProcess` tool's `buildBwrapArgs()` always emits `--unshare-all`, which unshares the network namespace. The `network` flag only controls a redundant `--unshare-net` push, so `network=true` never grants egress. Per bwrap docs, `--share-net` retains the network namespace and can only combine with `--unshare-all`.

## Goals / Non-Goals

**Goals:**
- Emit `--share-net` when `network=true` so the sandboxed process has network egress.
- Preserve default-deny: `network=false` keeps the network namespace unshared by `--unshare-all`.

**Non-Goals:**
- No change to the tool schema, execution paths, config, or other sandbox primitives.

## Decisions

**Decision: Replace the `--unshare-net` conditional with a `--share-net` conditional.**
- `buildBwrapArgs()` currently pushes `--unshare-net` when `network` is falsy. This is redundant because `--unshare-all` already unshares the network namespace.
- The fix changes the conditional to push `--share-net` when `network` is truthy. `--share-net` is the only bwrap flag that retains the network namespace when combined with `--unshare-all`.
- **Alternative considered:** Keep `--unshare-all` and add `--share-net` while also keeping `--unshare-net`. Rejected: `--unshare-net` is dead configuration given `--unshare-all`, and emitting both would be contradictory.
- **Alternative considered:** Drop `--unshare-all` and conditionally emit `--unshare-net`/`--share-net`. Rejected: `--unshare-all` provides broader namespace isolation (IPC, PID, user, mount, etc.) that the sandbox relies on; removing it would weaken isolation.

## Risks / Trade-offs

- [Misordering of flags] → `--share-net` is placed in the same position as the old `--unshare-net` conditional, before `--ro-bind`; bwrap accepts flag order independent of position.
- [Regression in default-deny] → `--share-net` is only emitted when `network=true`; the default `network=false` path emits no network flag, so `--unshare-all` keeps the network namespace unshared.
