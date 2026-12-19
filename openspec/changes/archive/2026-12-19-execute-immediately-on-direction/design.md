# Design

## Context

See proposal.md - Why. The system prompt `prompts/SYSTEM_PROMPT.md` contains numbered rules organized under section headers. The `### DELIVERY & OUTPUT` → `#### Delivery` section holds rules 3.1 through 3.7. The new directive must slot into this numbering scheme as a numbered rule.

## Goals / Non-Goals

**Goals:**
- Add a numbered directive instructing the agent to execute immediately on a clear directive.
- Keep numerical placement consistent with the existing prompt structure.

**Non-Goals:**
- No code changes to the prompt-loading logic (`src/memory/prompts.js`).
- No changes to other prompt files.

## Decisions

- **Placement:** Add the directive as rule 3.8 in the `#### Delivery` subsection of `DELIVERY & OUTPUT`, following the existing numbered rules 3.1–3.7. This keeps it in the section governing delivery behavior and avoids colliding with existing numbers.
- **Numbering:** Use the `X.Y` scheme already established (e.g., 3.8), not a new top-level number.
- **Content:** The directive reinforces existing rule 4.8 ("Execute directives without second-guessing") without contradicting it. It focuses on immediate execution without over-deliberation or looping.

## Risks / Trade-offs

- [Directive overlaps with rule 4.8] → The new directive is placed in the Delivery section and phrased to reinforce rather than duplicate rule 4.8, which lives in JUDGMENT & ENGAGEMENT.
- [Numbering collision] → Use 3.8, verified against the existing rules in the Delivery section.

## Migration Plan

Docs-only change; no migration or rollback concerns beyond reverting the prompt edit.

## Open Questions

None.
