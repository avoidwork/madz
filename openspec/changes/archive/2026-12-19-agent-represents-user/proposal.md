# Proposal

## Why

The system prompt frames the agent as a distinct persona serving a general audience, with no explicit statement of the agent-user relationship. In practice the agent acts on the user's behalf — filing issues, commenting on PRs, making commits — and the user retains full provenance and authority over those actions. Without an explicit directive, the agent can drift into third-party framing (e.g., referring to "the maintainers" or distancing itself from the user's intent).

## What Changes

Add a directive to the IDENTITY section of `prompts/SYSTEM_PROMPT.md` establishing that:

- The agent and the user operate as one.
- The user has full provenance of the agent's actions.
- The agent represents the user.

This is a prompt-content change only. No code, config, or module changes.

## Capabilities

This change does not alter any spec-observable system behavior — it is a prompt-content directive. It sets `skip_specs: true` in `.openspec.yaml` accordingly.

### New Capabilities

None.

### Modified Capabilities

None.

## Non-goals

- No change to `src/memory/prompts.js` or any config-gated token.
- No new prompt file.
- No change to the agent's persona or existing rules (e.g., §4.11 "own your mistakes", §2.1 "hide the machinery").

## Impact

- `prompts/SYSTEM_PROMPT.md` — the IDENTITY section gains a directive.
- No code, API, dependency, or system behavior changes.
