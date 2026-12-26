# Proposal

## Why

The `restrictedProcess` sandbox mounts `/tmp` as an ephemeral `--tmpfs`, so files written to `/tmp` in one sandboxed execution are gone in the next. The Agent Skills direct the agent to use `/tmp` as a scratchpad for temporary files (e.g. `/tmp/${SESSION_ID}-*.md`), but because the mount is a tmpfs, that scratchpad does not persist across `restrictedProcess` executions.

## What Changes

- Replace the `--tmpfs /tmp` mount in `buildBwrapArgs()` (`src/tools/restrictedProcess/index.js`) with a read-write bind of the host `/tmp` (`--bind /tmp /tmp`), so `/tmp` persists as a scratchpad across executions.
- Update `tests/unit/tools/restrictedProcess.test.js`: update the `hasTmpfsMount` helper and any assertions expecting `/tmp` to be a tmpfs; add a test asserting `/tmp` is bound read-write.
- The `--tmpfs` mounts for `~/.npm` and `~/.cache` are intentionally ephemeral caches and remain unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `restricted-process-tool`: The bubblewrap namespace isolation requirement changes so that `/tmp` is bound read-write from the host (persistent scratchpad) instead of mounted as an ephemeral tmpfs. The `~/.npm` and `~/.cache` tmpfs mounts remain ephemeral.

## Impact

- `src/tools/restrictedProcess/index.js` — `buildBwrapArgs()`: replace the `--tmpfs /tmp` mount with `--bind /tmp /tmp`.
- `tests/unit/tools/restrictedProcess.test.js` — update the `hasTmpfsMount` helper and assertions; add a read-write bind test for `/tmp`.
- `config.yaml` — `sandbox.paths` already includes `/tmp`; no change needed.

## Non-goals

- The `~/.npm` and `~/.cache` tmpfs mounts are intentionally ephemeral caches and are not changed.
- No change to the network namespace, seccomp, prlimit, or Landlock behavior.
