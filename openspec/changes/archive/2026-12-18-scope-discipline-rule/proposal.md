# Proposal

## Why

When given a focused request — e.g., a performance review of a specific module — the agent can drift into investigating the history or behavior of unrelated code. This wastes time and produces off-topic output. There is currently no explicit rule telling the agent to stay on task and abandon tangents. The existing rules ("Clarify when ambiguous" 4.7, "Report, don't loop" 2.7) address ambiguity and tool retries, not scope drift.

## What Changes

- Add a new rule **4.6 "Stay on task"** to `prompts/SYSTEM_PROMPT.md` under JUDGMENT & ENGAGEMENT, between 4.5 ("Warn briefly, proceed") and 4.7 ("Ask early, ask once"). The rule instructs the orchestrator to anchor every action to the original instruction and redirect back when a search, read, or trace leads somewhere unrelated. The numbering currently jumps 4.5 → 4.7; 4.6 is unused and is the natural home.
- Inject a universal, always-on scope-discipline directive into every subagent prompt via `src/agent/agentDefinitions.js`, mirroring the existing SILENT_MODE_INSTRUCTION injection pattern. A new `SCOPE_DISCIPLINE_INSTRUCTION` constant is appended unconditionally to each subagent's `systemPrompt` in `createAgentDefinition()`, so all 12 subagents carry the rule from a single injection point (DRY) without duplicating text across 12 prompt files.

## Capabilities

### New Capabilities

- `scope-discipline`: The behavior by which the orchestrator and every subagent stay anchored to the original instruction and redirect back when a search, read, or trace leads somewhere unrelated. Covers the orchestrator's rule 4.6 in `prompts/SYSTEM_PROMPT.md` and the always-on directive injected into all subagent prompts from `src/agent/agentDefinitions.js`.

### Modified Capabilities

- `system-prompt`: The orchestrator system prompt gains rule 4.6 "Stay on task" under JUDGMENT & ENGAGEMENT.
- `subagent-definitions`: The subagent system prompt requirement gains an always-on scope-discipline directive injected from `createAgentDefinition()`, distinct from the conditional SILENT_MODE directive.

## Impact

- **Code**: `prompts/SYSTEM_PROMPT.md` (new rule 4.6), `src/agent/agentDefinitions.js` (new `SCOPE_DISCIPLINE_INSTRUCTION` constant appended in `createAgentDefinition()`).
- **Tests**: `tests/unit/agentDefinitions.test.js` gains a test asserting the scope-discipline directive is present in every subagent's `systemPrompt`.
- **Dependencies**: None added. No new packages.
- **Docs**: None required beyond the prompt files themselves.

## Non-goals

- Renumbering existing rules 4.7–4.15 in `prompts/SYSTEM_PROMPT.md`.
- Editing the 12 individual subagent prompt files under `prompts/`.
- Changing the behavior of the SILENT_MODE injection.
- Adding any new dependencies.
