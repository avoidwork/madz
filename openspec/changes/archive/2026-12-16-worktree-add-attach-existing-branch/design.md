# Design

## Context

See proposal.md - Why. The `worktree add` handler in `src/tools/git/index.js` unconditionally builds `["worktree", "add", "-b", input.branch, input.path]`, and the Zod `superRefine` hard-requires `path`, `branch`, and `ref` for `worktree add`. The `create` boolean field already exists in the schema (used by `checkout`/`switch`/`branch`) but is not consulted by the worktree handler.

## Goals / Non-Goals

**Goals:**
- Reuse the existing `create` field to control whether `worktree add` creates a new branch or attaches to an existing one.
- Preserve the default create-new-branch behavior exactly.
- Relax the `superRefine` so `ref` is only required when creating a new branch.

**Non-Goals:**
- No changes to `worktree remove`, `list`, or `move`.
- No new schema fields.
- No CLI changes.

## Decisions

**Decision: Reuse the existing `create` boolean field to gate `-b`.**

When `create` is `true` (default), build `["worktree", "add", "-b", input.branch, input.path]` and append `input.ref` if present. When `create` is `false`, build `["worktree", "add", input.path, input.branch]` — omitting `-b` so git attaches the worktree to the existing branch.

Rationale: This is consistent with `checkout`/`switch`/`branch`, where `create` already controls whether a new branch is made. It avoids adding a new schema field and keeps the API uniform.

Alternatives considered:
- A new dedicated flag (e.g. `attach: true`) — rejected: adds a redundant field and diverges from the existing `create` pattern.
- Always requiring `ref` and using its absence to infer attach mode — rejected: ambiguous and breaks the existing contract.

**Decision: Default `create` to `true` in the worktree handler.**

Rationale: Preserves all existing callers and behavior. The schema already defaults `create` to `true` for the other actions; the worktree handler reads `input.create` with a default of `true`.

## Risks / Trade-offs

- [Attaching to a non-existent branch] → git fails with its own error, surfaced to the caller as `{ ok: false, error }`; no special handling needed.
- [Breaking the existing create-new-branch path] → mitigated by defaulting `create` to `true` and keeping the `-b` branch of the handler unchanged; covered by the existing test.

## Migration Plan

No migration needed. The change is backward-compatible: existing callers that omit `create` continue to create new branches.

## Open Questions

None.
