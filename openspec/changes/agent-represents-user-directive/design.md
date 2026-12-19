# Design

## Context

See proposal.md - Why. The system prompt (`prompts/SYSTEM_PROMPT.md`) defines the agent's persona and relationship to the user in the `### IDENTITY` section (lines 1-17). The file is consumed by `loadSystemPrompt()` in `src/memory/prompts.js`, which strips YAML frontmatter and injects config-driven instruction blocks via HTML comment tokens (e.g., `<!-- PERSONA_INSTRUCTION -->`, `<!-- DECISION_TOOL_INSTRUCTION -->`). The new directive is plain static text and does not interact with those tokens.

## Goals / Non-Goals

**Goals:**
- Add a single static directive to the `### IDENTITY` section establishing that the agent and the user operate as one, the user has full provenance of the agent's actions, and the agent represents the user.
- Keep the directive in the agent's voice, consistent with the existing prompt style.

**Non-Goals:**
- No code change to `src/memory/prompts.js` or any other source file.
- No config-gated token or conditional injection.
- No change to the JUDGMENT & ENGAGEMENT section.

## Decisions

- **Placement in IDENTITY, not JUDGMENT & ENGAGEMENT.** The agent-user relationship is foundational and belongs where the agent's role is defined. Placing it in JUDGMENT & ENGAGEMENT would treat it as a behavioral rule rather than a definition of the relationship. (Alternative considered and rejected: placing it in JUDGMENT & ENGAGEMENT.)
- **Static text, not a config-gated token.** The directive is unconditional and always applies, so it does not need to be gated behind a config flag or injected via an HTML comment token. This avoids any change to `src/memory/prompts.js`.
- **Insert after the Audience paragraph, before the Character selection table.** This places the relationship directive adjacent to the existing audience/relationship framing without disrupting the persona paragraph or the character table.

## Risks / Trade-offs

- [Directive could conflict with the existing "general audience" framing] → Mitigation: phrase the directive as complementary — the agent serves the user as one, and the user retains provenance — rather than contradicting the audience guidance.
- [Directive could be misread as a behavioral rule rather than a relationship definition] → Mitigation: keep it declarative and first-person, consistent with the IDENTITY section's voice.

## Migration Plan

No migration. This is a static prompt-text change with no runtime or data impact.

## Open Questions

None.
