# Design

## Context

The orchestrator and subagent prompts already carry a scope-discipline rule (4.6, "Stay on task") that keeps the agent anchored to the original instruction when a search or trace leads somewhere unrelated. This change adds a complementary behavior: treating clear user directives as commands to execute rather than propositions to validate. See proposal.md - Why for motivation.

The subagent prompts are loaded in `src/agent/agentDefinitions.js` via `createAgentDefinition()`, which already appends an always-on `SCOPE_DISCIPLINE_INSTRUCTION` constant after the conditional SILENT_MODE token replacement. This is the single injection point for universal subagent directives.

## Goals / Non-Goals

**Goals:**
- Add a rule (4.8) to `prompts/SYSTEM_PROMPT.md` under JUDGMENT & ENGAGEMENT instructing the orchestrator to execute clear directives directly.
- Define the single clarification exception (genuine ambiguity or real risk → ask once, crisply).
- Inject an always-on directive-execution directive into every subagent prompt from the single `createAgentDefinition()` injection point.

**Non-Goals:**
- Not changing the existing scope-discipline rule (4.6) or the "Ask early, ask once" rule (4.7).
- Not renumbering any existing rules.
- Not altering the git-operation permission rules in the subagent SAFETY sections.

## Decisions

**Decision 1: Number the new orchestrator rule 4.8.**
Rule 4.6 ("Stay on task") and 4.7 ("Ask early, ask once") already occupy the adjacent slots. The execute-directives rule is thematically paired with 4.7 (when to ask vs. when to execute), so it lands immediately after at 4.8. This keeps numbering contiguous without renumbering existing rules.

**Decision 2: Inject the subagent directive from `createAgentDefinition()`, not the prompt files.**
Mirrors the existing `SCOPE_DISCIPLINE_INSTRUCTION` pattern. A new `DIRECTIVE_EXECUTION_INSTRUCTION` constant is appended unconditionally after the SILENT_MODE replacement. This applies to all 12 subagents from a single point (DRY) and avoids duplicating text across the individual prompt files.

**Decision 3: Keep the directive always-on, not gated on `agent.silent`.**
Like scope-discipline, this is a behavioral rule that should apply regardless of silent mode. It is appended unconditionally, not behind a config flag.

**Alternatives considered:**
- Adding the rule text to each of the 12 subagent prompt files — rejected as it duplicates the text 12 times and violates DRY.
- Reusing the existing scope-discipline directive — rejected; scope-discipline addresses tangent-chasing, not second-guessing clear directives. They are distinct behaviors.

## Risks / Trade-offs

- [Risk: Overly aggressive execution could skip a needed clarification] → Mitigation: the rule explicitly defines the single exception (genuine ambiguity or real risk of doing the wrong thing) where the agent asks once, crisply.
- [Risk: The directive could conflict with the existing "Ask early, ask once" rule 4.7] → Mitigation: 4.7 governs ambiguous requests; the new rule governs clear, unambiguous directives. The two are complementary and the exception clause in the new rule points back to the clarification behavior.
