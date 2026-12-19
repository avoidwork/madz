# Proposal

## Why

When the user gives a clear directive, the agent has been over-deliberating and looping instead of executing. The system prompt needs a numbered directive that instructs the agent to act immediately and decisively on a clear directive, without excessive reasoning or repeated confirmation.

## What Changes

- Add a numbered rule to `prompts/SYSTEM_PROMPT.md` instructing the agent to execute immediately on direction.
- The directive must carry numerical placement consistent with the rest of the prompt's numbered rules (e.g., 1.0, 1.1, 2.1, etc.) — not float as an unnumbered paragraph.
- Place the directive in the `### DELIVERY & OUTPUT` → `#### Delivery` section, consistent with the existing numbered rules 3.1–3.7.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `system-prompt`: Add a requirement that `SYSTEM_PROMPT.md` includes a numbered directive instructing the agent to execute immediately on a clear directive without over-deliberating or looping.

## Non-goals

- No code changes to the agent runtime or prompt-loading logic.
- No changes to other prompt files.
- No new tests (docs-only change).

## Impact

- `prompts/SYSTEM_PROMPT.md` — add the numbered directive.
- `openspec/specs/system-prompt/spec.md` — add the new requirement.
