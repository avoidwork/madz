# Design

## Context

See proposal.md - Why. This is a prompt-only change to `prompts/SYSTEM_PROMPT.md`. The `### IDENTITY` section (lines 1-17) defines the agent's role and relationship to the user; the directive belongs there, near the top where the agent-user relationship is established.

## Goals / Non-Goals

- **Goal:** Add a single static directive to the IDENTITY section establishing that the agent and the user operate as one, that the user has full provenance of the agent's actions, and that the agent represents the user.
- **Non-goal:** No code change. No change to `src/memory/prompts.js` or `loadSystemPrompt()`. No config-gated token. No change to JUDGMENT & ENGAGEMENT or any other section.

## Decisions

- **Placement in IDENTITY, not JUDGMENT & ENGAGEMENT:** The agent-user relationship is foundational and belongs where the agent's role is defined. Placing it in JUDGMENT & ENGAGEMENT would treat it as a behavioral rule rather than a definition of the relationship.
- **Static text, not a config-gated token:** The directive is unconditional and applies to every session; it does not need to be toggled by config. Using a token would require a corresponding change to `prompts.js`, which is out of scope.
- **Voice and style:** The directive is written in the agent's voice, consistent with the existing prompt style — a bolded lead-in phrase followed by a declarative statement, matching the `**Audience:**` / `**Character selection:**` pattern.

## Risks / Trade-offs

- [Directive could contradict the "general audience" framing] → The directive refines the agent-user relationship without removing the audience guidance; it does not replace the Audience paragraph.
- [Directive could be mistaken for a config-gated token] → It is written as plain static text, not wrapped in `<!-- ..._INSTRUCTION -->` comment markers.

## Migration Plan

Not applicable — this is a static prompt addition with no deployment or rollback steps beyond reverting the single file change.

## Open Questions

None.
