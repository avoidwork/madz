# Proposal

## Why

The orchestrator's system prompt receives a silent-mode directive via token replacement in `src/memory/prompts.js` (`loadSystemPrompt`), gated on `config.agent.silent`. Subagent prompts do NOT receive this directive because `src/agent/agentDefinitions.js` (`createAgentDefinition`) loads each subagent prompt directly via `readFile` without running the token-injection logic. This creates inconsistent behavior: subagents emit commentary, progress updates, and narration between tool calls even when silent mode is enabled.

## What Changes

- Add a standard silent-mode directive to each of the 12 subagent prompt files under `prompts/`: CODING.md, SEARCH.md, DEBUG.md, CODE_REVIEW.md, RESEARCH.md, TESTING.md, DOCUMENTATION.md, SECURITY_AUDIT.md, PERFORMANCE.md, TEXT_EDITOR.md, SEO_ANALYST.md, TRANSLATOR.md.
- Insert the directive after the `### PERSONALITY` section and before the `### RULES` section, using a consistent `### SILENT MODE` heading followed by the canonical `RULE_31_SILENT` directive text from `src/memory/prompts.js`.
- Add a unit test asserting each subagent prompt file contains the silent-mode directive in the correct position (after persona/role, before rules).
- No runtime code changes to `src/memory/prompts.js` or `src/agent/agentDefinitions.js`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `subagent-definitions`: The "Subagent System Prompt" requirement is extended so each subagent system prompt SHALL include a silent-mode directive instructing the agent to remain silent during tool execution, matching the orchestrator's silent-mode behavior.

## Impact

- **Files modified:** 12 subagent prompt files under `prompts/`, plus a unit test in `tests/unit/`.
- **No dependencies:** prompt-content change only; no new npm packages or system dependencies.
- **No breaking changes.**

## Non-goals

- Modifying `prompts/SYSTEM_PROMPT.md` (orchestrator prompt — already handled by token injection).
- Changing the runtime token-injection logic in `src/memory/prompts.js` or `src/agent/agentDefinitions.js`.
- Injecting the directive at load time rather than editing each prompt file.
