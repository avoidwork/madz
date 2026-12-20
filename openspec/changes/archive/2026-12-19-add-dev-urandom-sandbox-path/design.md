# Design

## Context

See proposal.md - Why. The `restrictedProcess` tool builds a bubblewrap sandbox in `buildBwrapArgs` (`src/tools/restrictedProcess/index.js`). It applies `--ro-bind / /` making the whole filesystem read-only, then iterates `config.sandbox.paths` emitting `--bind <path> <path>` for each entry to make those paths writable. `/dev/urandom` is absent from the allowlist, so reads are denied inside the sandbox. The project's `.skills/` skills (create-feature, review-code, update-semver) generate session IDs with `head -c 8 /dev/urandom`.

## Goals / Non-Goals

**Goals:**
- Make `/dev/urandom` readable inside the sandbox by adding it to the `sandbox.paths` allowlist.

**Non-Goals:**
- No change to the bwrap flag-building logic, the schema default, or the `--ro-bind / /` isolation model.

## Decisions

- **Add `/dev/urandom` to `config.yaml` `sandbox.paths`.** The `--bind` loop already iterates `config.sandbox.paths`, so this single config change is sufficient — no code change to `src/tools/restrictedProcess/index.js` is required. Alternative considered: hardcoding a `--bind /dev/urandom /dev/urandom` in `buildBwrapArgs`. Rejected because it bypasses the config-driven allowlist and duplicates the existing loop's responsibility.
- **Do not change the schema default** in `src/config/schemas/sandbox.js`. `config.yaml` overrides the default, so the effective allowlist is what matters; changing the default would not fix the deployed config and would alter behavior for users who rely on the default.

## Risks / Trade-offs

- [Binding a device node] → bwrap `--bind` of a device node is valid and binds it writable; `/dev/urandom` is world-readable (`crw-rw-rw-`), so no permission issue.
- [Sandbox isolation] → `/dev/urandom` is a read-only entropy source with no persistent state; binding it does not weaken isolation.

## Migration Plan

No migration. The change is a config addition; on deploy the sandbox allowlist includes `/dev/urandom`.

## Open Questions

None.
