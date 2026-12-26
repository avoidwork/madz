# Design

## Context

See proposal.md - Why. The system prompt has no interrupt-handling directive, and rules 4.6, 3.8, and 2.12 conflict when a user sends a new statement mid-turn. The interrupt machinery already exists and works.

## Goals / Non-Goals

**Goals:**
- Add a single precedence directive to `prompts/SYSTEM_PROMPT.md` that defines interrupt handling.
- The directive resolves the 4.6 / 3.8 / 2.12 conflict by establishing that a new user message supersedes the in-progress task.
- The directive requires reconciling in-progress state (todo list, spawned processes) before responding.

**Non-Goals:**
- No code changes to the interrupt machinery.
- No changes to the clarify-pause flow.
- No changes to other prompt directives.

## Decisions

**Decision 1: Directive-only change, no code change.**
The interrupt machinery (`src/session/stateManager.js:207` `interrupt()`, `src/tui/conversationArea.js:535` `resumeProvider` path) already handles state reconciliation and resume. The gap is purely the missing prompt directive governing agent behavior. A directive-only change is minimal and focused.
- *Alternative considered:* Modify the interrupt machinery to force a specific behavior. Rejected — the machinery already works; the inconsistency is in the prompt's behavioral guidance, not the code.

**Decision 2: Place the directive in the JUDGMENT & ENGAGEMENT section, near the clarification rules.**
The interrupt-handling directive is a judgment/engagement rule, so it belongs with rules 4.7/4.8 (clarification & precedence). This keeps related behavioral guidance together.
- *Alternative considered:* Place it in the EXECUTION & TOOLING section. Rejected — that section covers tooling mechanics, not behavioral judgment.

**Decision 3: Scope the directive to genuine mid-turn interrupts, not the clarify-pause flow.**
The clarify-pause path (conversationArea.js:535) already routes a new message to `resumeProvider` to continue a paused agent. The new directive must not contradict this. It applies when a user sends a new statement mid-turn (e.g., ESC interrupt followed by a new message), not when a clarification question is pending.

## Risks / Trade-offs

- [The directive is behavioral guidance, not enforceable code] → Mitigation: This is the nature of a system prompt; the directive is clear and unambiguous so the agent follows it deterministically.
- [Risk of contradicting the clarify-pause flow] → Mitigation: The directive is explicitly scoped to genuine mid-turn interrupts, not the clarify-pause path.
