# Design

## Context

See proposal.md - Why. The `restrictedProcess` sandbox mounts `/tmp` as an ephemeral `--tmpfs` in `buildBwrapArgs()` (`src/tools/restrictedProcess/index.js`), so the scratchpad does not persist across executions. The host `/tmp` is a real directory already admitted by `config.sandbox.paths`.

## Goals / Non-Goals

**Goals:**
- Replace the `--tmpfs /tmp` mount with a read-write bind of the host `/tmp`.
- Keep the `~/.npm` and `~/.cache` tmpfs mounts unchanged (intentionally ephemeral caches).
- Update the test helper and assertions; add a test asserting `/tmp` is bound read-write.

**Non-Goals:**
- No change to network namespace, seccomp, prlimit, or Landlock behavior.
- No change to `config.yaml` (already includes `/tmp`).

## Decisions

**`--bind /tmp /tmp` over `--bind-try`:** The issue allows either. `--bind` is chosen because `/tmp` always exists on a Unix host, and the existing code already uses `--bind` for the app root and cwd in the same function, keeping mount semantics consistent. `--bind-try` would degrade gracefully if the source were absent, but that is not a realistic case for `/tmp`.

**Preserve ephemeral caches:** The `~/.npm` and `~/.cache` tmpfs mounts are intentionally ephemeral (correctness over warmth). Only the `/tmp` mount changes; the tmpfs mounts for the caches remain.

## Risks / Trade-offs

- [Binding `/tmp` read-write exposes the host scratchpad to the sandbox] → This is the intended behavior; `/tmp` is a scratchpad and is already in `config.sandbox.paths`, so it is already admitted by the sandbox path resolver.
- [Accidental change to the `~/.npm`/`~/.cache` tmpfs mounts] → The change is scoped to the single `--tmpfs /tmp` mount; the cache mounts are in a separate `if (homePath)` block and are untouched.
