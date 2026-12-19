# Design

## Context

See proposal.md - Why. This is a prompt-content change to `prompts/SYSTEM_PROMPT.md`; no architectural or cross-cutting concerns apply.

## Goals / Non-Goals

**Goals:**
- Add a directive to the IDENTITY section establishing the agent-user relationship.

**Non-Goals:**
- No code, config, or module changes.
- No change to `src/memory/prompts.js`.

## Decisions

- **Placement in IDENTITY section:** The agent-user relationship is foundational and belongs where the agent's role is defined, not in JUDGMENT & ENGAGEMENT.
- **Static text, not a config-gated token:** The directive is unconditional and applies to every session, so it is plain prose in the prompt file rather than an injected instruction block.

## Risks / Trade-offs

- The directive must not contradict existing rules (§4.11 "own your mistakes", §2.1 "hide the machinery"). The wording is crafted to complement, not conflict.
