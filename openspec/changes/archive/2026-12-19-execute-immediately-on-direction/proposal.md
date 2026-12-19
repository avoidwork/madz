# Proposal

## Why

When the user gives a clear directive, the agent has been over-deliberating and looping instead of executing. The system prompt already instructs the agent to treat clear directions as commands to execute, but it lacks an explicit directive to act immediately and decisively on a clear directive without excessive reasoning or repeated confirmation.

## What Changes

- Add a numbered directive to `prompts/SYSTEM_PROMPT.md` instructing the agent to execute immediately on a clear directive from the user.
- The directive must carry numerical placement consistent with the rest of the prompt's numbered rules (e.g., 1.0, 1.1, 2.1, 4.1) — not float as an unnumbered paragraph.
- The directive must be plain static text, not an HTML comment token.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `directive-execution`: Add a requirement that the orchestrator system prompt instruct the agent to execute immediately on a clear directive, acting decisively without over-deliberating or looping.

## Impact

- `prompts/SYSTEM_PROMPT.md` — the file to modify.
- No code changes. No dependency or API changes.

## Non-goals

- No changes to the IDENTITY section.
- No changes to other directives or rules.
- No code changes.
