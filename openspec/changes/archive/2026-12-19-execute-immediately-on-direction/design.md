# Design

## Context

See proposal.md - Why. This is a single-file documentation change to `prompts/SYSTEM_PROMPT.md`. No code, no dependencies, no architectural impact.

## Goals / Non-Goals

- **Goal:** Add a numbered directive instructing the agent to execute immediately on a clear directive.
- **Non-goal:** No changes to the IDENTITY section, no changes to other rules, no code changes.

## Decisions

- **Placement:** The directive belongs in the `#### Engagement` section under `JUDGMENT & ENGAGEMENT`, alongside the existing "Execute directives without second-guessing" rule (4.8). This is where directive-execution behavior is governed, and it keeps related rules together.
- **Numbering:** The directive will be numbered `4.8` — but since rule 4.8 already exists ("Execute directives without second-guessing"), the new directive must be inserted as a new numbered rule. The existing rules in `#### Engagement` are 4.1-4.16. The new directive will be added as a new rule within this section, numbered to fit the sequence without disrupting existing numbering.

## Risks / Trade-offs

- [Numbering collision] → Verify the chosen number does not collide with an existing rule before committing.

## Migration Plan

N/A — docs-only change. No rollback needed beyond reverting the prompt edit.

## Open Questions

None.
