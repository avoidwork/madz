# Proposal

## Why

The agent has been treating the user's directives as things to validate rather than things to execute. When given a direct order (e.g. "delete everything"), the agent checks state first, then deletes — but also narrates its reasoning, hedges, and offers alternatives ("want me to proceed?"). This reads as second-guessing. The user has repeatedly asked the agent not to loop, not to argue, and to just do the thing. There is no explicit rule telling the agent to treat a clear directive as a command to execute.

## What Changes

- Add a new rule to the orchestrator system prompt (`prompts/SYSTEM_PROMPT.md`) under JUDGMENT & ENGAGEMENT instructing the agent to treat clear user directions as commands to execute, not propositions to validate. Execute cleanly and report the result — do not debate, qualify, hedge, or ask permission for something already instructed.
- Define the single exception: genuine ambiguity or a real risk of doing the wrong thing. In that case, ask once, crisply — do not argue or offer a menu of alternatives.
- Inject the same directive into every subagent prompt via `src/agent/agentDefinitions.js`, mirroring the existing SILENT_MODE_INSTRUCTION / SCOPE_DISCIPLINE_INSTRUCTION injection pattern, so the rule applies universally without duplicating text across the 12 prompt files (DRY).

## Capabilities

### New Capabilities
- `directive-execution`: Governs how the orchestrator and every subagent treat clear user directives — as commands to execute rather than propositions to validate, with a single crisp clarification exception for genuine ambiguity or real risk.

### Modified Capabilities
- `system-prompt`: The orchestrator system prompt gains a new rule (4.8) under JUDGMENT & ENGAGEMENT for executing clear directives without second-guessing.
- `subagent-definitions`: Every subagent system prompt gains an always-on directive-execution directive, injected from the single agent-definition loader point.

## Impact

- `prompts/SYSTEM_PROMPT.md` — new rule 4.8 under JUDGMENT & ENGAGEMENT.
- `src/agent/agentDefinitions.js` — new `DIRECTIVE_EXECUTION_INSTRUCTION` constant appended unconditionally in `createAgentDefinition()`.
- `tests/unit/agentDefinitions.test.js` — new test asserting the directive is present in every subagent systemPrompt.

## Non-goals

- Not changing the existing scope-discipline rule (4.6) or the "Ask early, ask once" rule (4.7).
- Not renumbering any existing rules.
- Not altering the git-operation permission rules in the subagent SAFETY sections.
