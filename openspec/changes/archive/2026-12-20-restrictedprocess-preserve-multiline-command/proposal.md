# Proposal

## Why

The `restrictedProcess` tool embeds the command into the bubblewrap invocation via `JSON.stringify`, which collapses newlines into literal `\n`. Multi-line commands — such as the create-feature skill's session-ID block — fail inside the sandbox with `sh: 1: SESSION_ID=: not found`, because the inner shell receives the command with literal backslash-n instead of real line breaks. This breaks the create-feature pipeline, which relies on multi-line commands in the sandbox.

## What Changes

- Pass the command to the inner `sh -c` as a separate argv element instead of embedding it in a shell string via `JSON.stringify`.
- Open the seccomp filter and pass it as fd 3 through the spawn `stdio` (instead of the `3<file` shell redirection), so the outer `sh -c` wrapper is no longer needed.
- Add a `buildSpawnArgs()` helper that returns the spawn command, argv, and optional seccomp filter fd, used by both foreground and background execution paths.
- Close the seccomp filter fd after the child exits.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `restricted-process-tool`: The bubblewrap namespace isolation requirement is updated so the sandboxed command is passed to the inner shell as a separate argv element, preserving newlines in multi-line commands, and the seccomp filter is passed as fd 3 via the spawn stdio rather than a shell redirection.

## Impact

- `src/tools/restrictedProcess/index.js` — `buildBwrapArgs()` returns an argv array (no longer a shell string); new `buildSpawnArgs()` helper; foreground and background execution paths use it.
- `tests/unit/tools/restrictedProcess.test.js` — updated `buildBwrapArgs` assertions for the array return type; added a regression test for multi-line command execution.
- `openspec/specs/restricted-process-tool/spec.md` — requirement and scenarios updated.
- No config, API, or dependency changes.

## Non-goals

- Not changing the `/dev/urandom` or `/dev/null` bindings.
- Not changing the `--dev /dev` mount or other device nodes.
- Not changing the prlimit or Landlock behavior.
