# Proposal

## Why

The `restrictedProcess` tool advertises bubblewrap (bwrap) isolation, but the container image never installs the `bubblewrap` package, so `hasBinary("bwrap")` always returns false in production and the sandbox silently degrades to prlimit-only. Separately, the bwrap branch passes `--unshare-net` unconditionally, ignoring the `network` option, so a caller requesting `network: true` still gets network egress denied.

## What Changes

- Add `bubblewrap` to the `apt-get install` package list in the runtime stage of `Dockerfile` so the advertised isolation actually engages.
- Extract the bwrap argument construction into an exported `buildBwrapArgs(command, network)` helper in `src/tools/restrictedProcess/index.js`.
- Make the bwrap argument list honor the `network` option: include `--unshare-net` only when `network` is false, in both `executeForeground` and `executeBackground`.
- Extend `tests/unit/tools/restrictedProcess.test.js` to assert `buildBwrapArgs` includes `--unshare-net` when network is false and omits it when true.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `restricted-process-tool`: The bubblewrap namespace isolation requirement changes so the bwrap argument list honors the `network` option, dropping `--unshare-net` when network egress is allowed.

## Impact

- `Dockerfile` — runtime stage package list gains `bubblewrap`.
- `src/tools/restrictedProcess/index.js` — new exported `buildBwrapArgs` helper; both execution paths delegate to it.
- `tests/unit/tools/restrictedProcess.test.js` — new `buildBwrapArgs` tests.

## Non-goals

- No change to the bwrap flag set beyond the network flag (`--unshare-all`, `--cap-drop ALL`, `--die-with-parent`, `--new-session`, `--seccomp` are unchanged).
- No change to prlimit, Landlock, or process-group kill behavior.
- No change to the `network` option's default (still `false`).
