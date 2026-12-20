# Design

## Context

See proposal.md - Why. This is a documentation-only change to `.skills/update-semver/SKILL.md`. The skill's preamble already carries an `EXECUTION RULE` note and a `WORKTREE SCOPING RULE` block; the network-egress requirement belongs alongside them as a cross-cutting execution rule.

## Goals / Non-Goals

**Goals:**
- Add a network-egress requirement note to the `update-semver` skill's preamble.
- Make the note explicit about which commands require egress (`npm install`, `npm run changelog`, `gh pr create`, `gh pr merge`) and why (`restrictedProcess` denies network by default).

**Non-Goals:**
- Not changing any runtime code, tests, or build artifacts.
- Not adding the note to every individual bash block.
- Not making it a blanket "always enable network" rule.

## Decisions

- **Place the note in the preamble, not per-block.** The preamble is the established location for cross-cutting execution rules (EXECUTION RULE, WORKTREE SCOPING RULE). Adding it to every block would be noisy and redundant.
- **Wording mirrors the existing NETWORK EGRESS RULE note** already present in the skill, extended to name the specific commands that hit network services. This keeps the skill's documentation consistent with the other `gh`-shelling skills.
- **No spec delta.** This is a docs-only change; `skip_specs: true` is set in `.openspec.yaml`.

## Risks / Trade-offs

- [Wording drift across skills] → Keep the note's phrasing aligned with the existing NETWORK EGRESS RULE note to avoid inconsistency.
- [No behavioral enforcement] → The note is documentation; enforcement is the agent's responsibility when executing the skill. Acceptable for a docs-only change.
