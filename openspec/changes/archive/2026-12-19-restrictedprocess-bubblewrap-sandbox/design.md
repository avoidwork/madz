# Design

## Context

See proposal.md - Why. The `restrictedProcess` tool in `src/tools/restrictedProcess/index.js` already detects and uses bwrap when present, but the runtime image never installs `bubblewrap`, so the isolation never engages in production. The bwrap argument array is also inlined in two places (`executeForeground` and `executeBackground`), each passing `--unshare-net` unconditionally.

## Goals / Non-Goals

**Goals:**
- Install `bubblewrap` in the runtime image so the advertised isolation engages.
- Make the bwrap argument list honor the `network` option in both execution paths.
- Extract the bwrap argument construction into a single testable helper.

**Non-Goals:**
- No change to the bwrap flag set beyond the network flag.
- No change to prlimit, Landlock, or process-group kill behavior.
- No change to the `network` option's default (`false`).

## Decisions

**Decision: Add `bubblewrap` to the runtime apt-get install list.**
The runtime stage (`FROM node:26-slim`) installs system packages in one `apt-get install -y` command. Appending `bubblewrap` there is the minimal change that makes `hasBinary("bwrap")` return true in the shipped image. `bubblewrap` is a standard Debian package available in the `node:26-slim` (Debian) repos, so no extra repo or download step is needed (unlike terraform/tflint, which are fetched as binaries).

**Decision: Extract `buildBwrapArgs(command, network)` as an exported helper.**
This mirrors the existing `buildPrlimitArgs(rlimits)` helper already in the module. Exporting it makes the network behavior unit-testable without a live bwrap binary, which is the core requirement. Both `executeForeground` and `executeBackground` delegate to it, eliminating the duplicated inline array.

**Decision: Include `--unshare-net` only when `network` is false.**
The `network` option defaults to `false`, so default behavior (network denied) is preserved. When `network: true`, the flag is dropped so the sandboxed command can reach the network. The flag is inserted after `--new-session` and before `--seccomp`, preserving the existing flag ordering.

**Alternatives considered:**
- Keeping the inline arrays and only conditionally pushing `--unshare-net` — rejected because it leaves the logic duplicated across two functions and untestable without a live bwrap binary.
- Using a config-driven network allowlist (already present in the spec) — not needed here; the `network` boolean option is the direct control.

## Risks / Trade-offs

- [Adding `bubblewrap` increases image size slightly] → Acceptable; it is a small, standard package and the isolation it enables is the advertised behavior.
- [The `network: true` path now allows egress under bwrap] → This is the intended fix; the `network` option is the explicit caller control.
- [bwrap may fail on kernels without user namespaces] → Existing graceful degradation (`hasBinary` check + `bwrap: "unavailable"` reporting) already handles this; unchanged.
