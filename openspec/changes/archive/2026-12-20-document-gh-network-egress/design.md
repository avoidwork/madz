# Design

## Context

See proposal.md - Why. The 8 skills that shell out to `gh` need a network-egress requirement note in their preamble. The `restrictedProcess` tool denies network by default, so `gh` calls fail unless `network: true` is passed.

## Goals / Non-Goals

**Goals:**
- Add a requirement note to the EXECUTION RULE preamble block of each of the 8 skills.
- Add the note to the WORKTREE SCOPING block for the 3 skills that have one.
- Use the suggested wording from the issue.

**Non-Goals:**
- No code or behavior changes.
- No changes to skills that do not shell out to `gh`.

## Decisions

- **Placement:** Add the note to the preamble (EXECUTION RULE block) rather than every individual bash block. The preamble is the established place for cross-cutting execution rules; adding to every block would be too noisy.
- **Requirement, not suggestion:** The note is phrased as a requirement ("must be executed with network egress enabled"), matching the issue's intent.
- **Not a blanket rule:** The note is scoped to commands that need egress, not a blanket "always enable network" rule, which would disable the default-deny security guard.
- **Wording:** Use the issue's suggested wording verbatim.

## Risks / Trade-offs

- [Note could be missed by agents] → Placed in the preamble where all execution rules live, and in the WORKTREE SCOPING block for the 3 skills that have one.
- [Over-broad application] → Scoped to the 8 skills that shell out to `gh`; skills routing git through the `git` tool (git-tag, purge-branches) and openspec-* skills are excluded.
