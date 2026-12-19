# Design

## Context

See proposal.md - Why. The `restrictedProcess` tool builds a bubblewrap sandbox in `buildBwrapArgs` (`src/tools/restrictedProcess/index.js`). It applies `--ro-bind / /` (line 97) making the whole filesystem read-only, then iterates `config.sandbox.paths` (lines 101-103) emitting `--bind <path> <path>` for each entry to make those paths writable. `/dev/null` is absent from the allowlist, so it stays read-only and reads/writes are denied.

## Goals / Non-Goals

- **Goal:** Make `/dev/null` readable and writable inside the sandbox by adding it to the `sandbox.paths` allowlist.
- **Non-goal:** No change to the bwrap flag-building logic, the schema default, or the `--ro-bind / /` isolation model.

## Decisions

- **Add `/dev/null` to `config.yaml` `sandbox.paths`.** The `--bind` loop already iterates `config.sandbox.paths`, so this single config change is sufficient — no code change to `src/tools/restrictedProcess/index.js` is required. Alternative considered: hardcoding a `--bind /dev/null /dev/null` in `buildBwrapArgs`. Rejected because it bypasses the config-driven allowlist and duplicates the existing loop's responsibility.
- **Do not change the schema default** in `src/config/schemas/sandbox.js`. `config.yaml` overrides the default, so the effective allowlist is what matters; changing the default would not fix the deployed config and would alter behavior for users who rely on the default.

## Risks / Trade-offs

- [Binding a device node] → bwrap `--bind` of a device node is valid and binds it writable; `/dev/null` is world-writable (`crw-rw-rw-`), so no permission issue.
- [Sandbox isolation] → `/dev/null` is a sink device with no persistent state; binding it writable does not weaken isolation.

## Migration Plan

No migration. The change is a config addition; on deploy the sandbox allowlist includes `/dev/null`.

## Open Questions

None.
