# Design

## Context

See proposal.md - Why. The `restrictedProcess` tool builds the bubblewrap invocation as a single shell string in `buildBwrapArgs()` (`src/tools/restrictedProcess/index.js`), embedding the command via `JSON.stringify(command)` and appending `sh -c <command>`. Because the whole string is run through an outer `sh -c`, the embedded command's newlines are collapsed into literal `\n` (the two-character sequence), so multi-line commands fail inside the sandbox.

## Goals / Non-Goals

**Goals:**
- Preserve newlines in multi-line commands passed to the sandboxed shell.
- Keep the seccomp filter applied to the sandboxed command.
- Keep the existing sandbox flags (namespace isolation, `/dev/urandom` bind, network default-deny) unchanged.

**Non-Goals:**
- Changing the `/dev/urandom` or `/dev/null` bindings.
- Changing the prlimit or Landlock behavior.
- Changing the tool's public interface or return shape.

## Decisions

**Pass the command as a separate argv element to the inner `sh -c`.** `buildBwrapArgs()` now returns an argv array ending in `["sh", "-c", command]`, where `command` is a single argv element. Spawning `bwrap` directly with this argv (rather than via an outer `sh -c`) preserves newlines exactly.

- **Why not keep the shell-string approach:** Embedding via `JSON.stringify` is lossy for newlines. Passing the command as a separate argv element is the only way to carry multi-line commands intact.
- **Alternative considered:** Escaping newlines in the command string. Rejected because it is fragile and does not generalize to arbitrary shell metacharacters.

**Pass the seccomp filter as fd 3 via the spawn `stdio`.** The `--seccomp 3` argument requires the filter on fd 3. Previously this was done with the `3<file` shell redirection, which forced the whole invocation through an outer `sh -c`. Now the filter is opened with `openSync()` and passed as the fourth `stdio` entry, so `bwrap` is spawned directly with no outer shell.

- **Why not keep the `3<file` redirection:** It requires an outer `sh -c`, which is what necessitated the shell-string embedding in the first place.
- **Alternative considered:** Passing the filter path via `--seccomp <path>` directly. Rejected because `--seccomp` takes a file descriptor number, not a path.

**Add a `buildSpawnArgs()` helper.** It centralizes the spawn command/argv/fd selection across the foreground and background paths, returning `{ cmd, args, filterFd }`. The caller closes `filterFd` after the child exits.

## Risks / Trade-offs

- [Filter fd leak if the child fails to spawn] → The fd is closed in the `close` handler (foreground) and immediately after `unref()` (background); the `error` handler also resolves, but the fd is closed on `close` which fires after `error`. Acceptable.
- [Direct `bwrap` spawn requires the filter path to exist] → The filter is colocated with the module and resolved from `import.meta.url`; it is present in the repo.
- [Behavior change for the prlimit fallback path] → `buildSpawnArgs` keeps the prlimit path unchanged (argv-based `prlimit ... sh -c command`), so no regression there.

## Migration Plan

No migration. The change is internal to the spawn mechanism; the tool's public interface and return shape are unchanged.

## Open Questions

None.
