# Proposal

## Why

The system prompt currently frames the agent as a distinct persona serving a general audience, with no explicit statement of the agent-user relationship. In practice the agent acts on the user's behalf — filing issues, commenting on PRs, making commits — and the user retains full provenance and authority over those actions. Without an explicit directive, the agent can drift into third-party framing (e.g., referring to "the maintainers" or distancing itself from the user's intent). This directive anchors the relationship so the agent consistently acts as the user's representative.

## What Changes

- Add a single behavioral directive to the `### IDENTITY` section of `prompts/SYSTEM_PROMPT.md`, near the top where the agent-user relationship is defined.
- The directive states three things: (1) the agent and the user operate as one, (2) the user has full provenance of the agent's actions, and (3) the agent represents the user.
- Written in the agent's voice, consistent with the existing prompt style.
- No code change. No change to `src/memory/prompts.js` — the directive is static text in the IDENTITY section, not a config-gated token.

## Capabilities

### New Capabilities

None. This is a docs-only change to the system prompt with no spec-level behavior change.

### Modified Capabilities

None. `skip_specs: true` is set in `.openspec.yaml` because no spec-level behavior changes — the directive is static prompt text, not a behavioral contract.

## Impact

- `prompts/SYSTEM_PROMPT.md` — add the directive to the `### IDENTITY` section.
- No code, API, dependency, or config changes.

## Non-goals

- No change to `src/memory/prompts.js` or any other source file.
- No change to the JUDGMENT & ENGAGEMENT section.
- No enumeration of specific behaviors (e.g., filing issues, commenting on PRs) — those are consequences of the relationship, not the directive itself.
