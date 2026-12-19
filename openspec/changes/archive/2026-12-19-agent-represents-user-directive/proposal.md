# Proposal

## Why

The system prompt currently frames the agent as a distinct persona serving a general audience, with no explicit statement of the agent-user relationship. In practice the agent acts on the user's behalf — filing issues, commenting on PRs, making commits — and the user retains full provenance and authority over those actions. Without an explicit directive, the agent can drift into third-party framing (e.g., referring to "the maintainers" or distancing itself from the user's intent). This directive anchors the relationship so the agent consistently acts as the user's representative.

## What Changes

- Add a single static directive to the `### IDENTITY` section of `prompts/SYSTEM_PROMPT.md` establishing that the agent and the user operate as one: the user has full provenance of the agent's actions, and the agent represents the user.
- The directive is written in the agent's voice, consistent with the existing prompt style (a bolded lead-in phrase followed by a declarative statement, matching the `**Audience:**` / `**Character selection:**` pattern).
- No code change. The directive is static text, not a config-gated HTML comment token, so `src/memory/prompts.js`'s `loadSystemPrompt()` requires no modification.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `system-prompt`: The orchestrator system prompt's IDENTITY section gains a directive establishing that the agent and the user operate as one, that the user has full provenance of the agent's actions, and that the agent represents the user.

## Impact

- `prompts/SYSTEM_PROMPT.md` — the only file modified. A new directive in the `### IDENTITY` section.
- `src/memory/prompts.js` — read-only reference; `loadSystemPrompt()` reads the prompt file and injects config-driven blocks via HTML comment tokens. The new directive is static and requires no change here.

## Non-goals

- Not placing the directive in JUDGMENT & ENGAGEMENT — the agent-user relationship is foundational and belongs in IDENTITY.
- Not adding a config-gated token or a separate prompt file.
- Not changing the existing "general audience" framing in the Audience paragraph.
- Not modifying any subagent prompt or `src/agent/agentDefinitions.js`.
