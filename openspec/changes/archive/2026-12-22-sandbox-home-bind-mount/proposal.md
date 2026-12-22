# Proposal

## Why

The `restrictedProcess` bubblewrap sandbox exports `HOME=/home/madz` into the namespace but never bind-mounts that path, and never binds `/etc/passwd`. Any command that needs the user database or SSH credentials fails inside the sandbox with `No user exists for uid 1001` — during uid resolution, before a network connection is ever opened. The failure presents as an auth or network problem and is neither.

## What Changes

- Bind the home directory into the bubblewrap sandbox, so the `$HOME` the sandbox already exports resolves to a real directory.
- Bind `/etc/passwd` and `/etc/group` read-only, so libc user and group lookups succeed inside the namespace.
- Route the home path through the existing path resolver before mounting, so a symlinked or out-of-allowlist home cannot widen the sandbox.
- Add unit tests asserting the bubblewrap argument list carries both binds, in both network modes.

Non-breaking: no option, signature, or config key changes. The mount list grows; nothing existing is removed.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `restricted-process-tool`: the "bubblewrap namespace isolation with graceful degradation" requirement gains two scenarios — the home directory is bound so `$HOME` resolves inside the namespace, and `/etc/passwd` and `/etc/group` are bound so user and group lookups succeed. Both binds degrade gracefully when the host path is absent.

## Impact

- `src/tools/restrictedProcess/index.js` — `buildBwrapArgs()` gains the home bind and the `/etc/passwd` and `/etc/group` binds.
- `src/sandbox/pathResolver.js` — consumed, not modified. The home path is validated through `resolvePath()` rather than pushed raw.
- `tests/unit/tools/restrictedProcess.test.js` — new tests for the mount list.
- Security surface: mounting home exposes `~/.ssh` to sandboxed commands. The bind is read-only, the network default-deny is untouched, and validation goes through the established path resolver.

## Non-goals

- Reconciling the `/tmp` divergence — `sandbox.paths` declares `/tmp`, but the argument list binds an empty `--tmpfs`. Recorded on issue 2753 for follow-up; not fixed here.
- Making `sandbox.paths` drive the mount list. That config key is a tool-layer validation input, not a mount input, and rewiring it would silently widen the sandbox to whatever an operator declares.
- Any change to `src/sandbox/pathResolver.js` or to the `git` tool.