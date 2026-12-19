# Design

## Context

See proposal.md - Why. The `restrictedProcess` tool's `buildBwrapArgs()` in `src/tools/restrictedProcess/index.js` mounts the root filesystem read-only (`--ro-bind / /`) with no writable bind, so the sandboxed shell cannot write to any path including the configured `sandbox.paths` allowlist.

## Goals / Non-Goals

**Goals:**
- Emit a writable `--bind <path> <path>` for each entry in `config.sandbox.paths` inside `buildBwrapArgs()`.
- Keep the `--ro-bind / /` root mount unchanged so the rest of the filesystem remains read-only.

**Non-Goals:**
- No change to `pathResolver.js`, the file tools, or the config schema.
- No change to network/rlimit behavior or the Landlock layer.

## Decisions

- **Source of the allowlist:** `config` is loaded at module scope via `loadConfig()` (line 11 of `src/tools/restrictedProcess/index.js`), so `config.sandbox.paths` is available directly in `buildBwrapArgs()`. Fall back to `[]` if `config.sandbox.paths` is undefined.
- **Bind placement:** Insert the `--bind` flags after the `--ro-bind / /` root mount, in deterministic array order, so the exact-string test remains stable.
- **Alternative considered:** Passing the allowlist as a parameter to `buildBwrapArgs()`. Rejected because the module already holds the resolved config at module scope and the issue specifies reading `config.sandbox.paths` directly.
- **Writable bind semantics:** `--bind <path> <path>` makes the allowlisted path writable while the root mount stays read-only, preserving isolation. This is the narrowest scoping that satisfies the requirement.

## Risks / Trade-offs

- [A configured path that does not exist on the host] → bubblewrap creates the destination; the bind still applies. No mitigation needed for the configured `/tmp` and project cwd paths.
- [Ordering of `--bind` flags changes the exact-string test] → the flags are appended in array order after the root mount, and the test is updated to match the deterministic output.
