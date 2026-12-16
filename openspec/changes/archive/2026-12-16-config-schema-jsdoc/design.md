# Design

## Context

See proposal.md - Why. The config layer's exported Zod schema constants in `src/config/schemas/` are undocumented. This is a docs-only change: add JSDoc blocks to the 27 exported constants that lack an immediately-preceding doc comment.

## Goals / Non-Goals

**Goals:**
- Add a JSDoc block immediately preceding each affected exported constant.
- Each block describes the schema's purpose and, where relevant, notes it is a Zod schema defining a section of the resolved config.
- Keep the change docs-only (no behavioral or schema-definition changes).

**Non-Goals:**
- No changes to schema definitions, values, or runtime behavior.
- No changes outside `src/config/schemas/`.
- No new tests (existing tests and lint must still pass).

## Decisions

- **JSDoc placement:** Place the `/** ... */` block immediately above each declaration, with no intervening blank lines or statements, so the comment attaches to the exported constant.
- **No duplication:** Only annotate constants that lack an immediately-preceding doc comment; leave existing comments untouched.
- **skip_specs:** This is a docs-only change with no spec-level behavior change, so `skip_specs: true` is set in `.openspec.yaml` and no spec deltas are created.

## Risks / Trade-offs

- [Accidental behavioral change] → Keep the diff to comment-only lines; verify via `git diff` that no non-comment lines changed.
- [Duplicate JSDoc on already-documented constants] → Audit each file before editing; only annotate constants lacking a preceding comment.
