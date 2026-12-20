# Design

## Context

See proposal.md - Why. The `restrictedProcess` tool builds bubblewrap arguments in `buildBwrapArgs()` (`src/tools/restrictedProcess/index.js`). It currently mounts `/dev` via `--dev /dev`, which creates a minimal devtmpfs whose device-node set varies by bubblewrap version and host `/dev` contents. `/dev/urandom` is therefore not reliably present, breaking commands that read random bytes.

## Goals / Non-Goals

**Goals:**
- Make `/dev/urandom` reliably readable inside the bubblewrap sandbox.
- Verify the fix inside an actual bubblewrap execution, not just by editing config.

**Non-Goals:**
- Changing the `--dev /dev` mount or other device nodes.
- Changing `/dev/null` writable binding behavior.

## Decisions

**Bind `/dev/urandom` explicitly with `--dev-bind`.** Add `--dev-bind /dev/urandom /dev/urandom` to the argument list in `buildBwrapArgs()`, immediately after the `--dev /dev` mount. This guarantees the device node is present regardless of what `--dev` produces.

- **Why `--dev-bind`, not `--ro-bind`:** A plain `--ro-bind` of a device node fails with "Permission denied" inside the sandbox because the device is not re-created in the sandbox's devtmpfs. `--dev-bind` re-creates the device node, so reads succeed. This was verified empirically inside an actual bubblewrap execution.
- **Alternative considered:** Adding `/dev/urandom` to `config.sandbox.paths` (bound writable). Rejected because that path is used by the path-validation layer and does not address the `--dev` variability.

## Risks / Trade-offs

- [Read-only bind may fail if host `/dev/urandom` is absent] → `--ro-bind` fails hard if the source is missing. `/dev/urandom` is a standard device present on all Linux hosts; acceptable risk. (Could use `--ro-bind-try` to degrade gracefully, but the issue requires the device to be present, so a hard bind is correct.)

## Migration Plan

No migration. The change is additive to the bubblewrap argument list; existing behavior is unchanged except that `/dev/urandom` is now guaranteed present.

## Open Questions

None.
