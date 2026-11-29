# Design

## Context

The orchestrator's system prompt receives a silent-mode directive via token replacement in `src/memory/prompts.js` (`loadSystemPrompt`), gated on `config.agent.silent`, using the `RULE_31_SILENT` constant (line 58). Subagent prompts do NOT receive this directive because `src/agent/agentDefinitions.js` (`createAgentDefinition`) loads each subagent prompt directly via `readFile(join(PROMPTS_DIR, promptFile))` without running the token-injection logic. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- Add the canonical silent-mode directive to each of the 12 subagent prompt files under `prompts/`.
- Place the directive after the `### PERSONALITY` section and before the `### RULES` section, using a consistent `### SILENT MODE` heading.
- Add a unit test asserting directive presence and correct position.

**Non-Goals:**
- Modifying `prompts/SYSTEM_PROMPT.md` (orchestrator prompt).
- Changing runtime token-injection logic in `src/memory/prompts.js` or `src/agent/agentDefinitions.js`.
- Injecting the directive at load time rather than editing each prompt file.

## Decisions

**Decision: Edit each prompt file directly rather than injecting at load time.**
The issue explicitly prefers a standard directive present in each prompt file for consistency and visibility across the prompt corpus. Editing each file directly is chosen over the alternative of injecting at load time in `src/agent/agentDefinitions.js` (mirroring the orchestrator's token-injection approach). Rationale: the user wants the directive visible and consistent in the prompt corpus, and this avoids coupling subagent prompt content to runtime config logic.

**Decision: Use a `### SILENT MODE` heading followed by the canonical `RULE_31_SILENT` text.**
Each subagent prompt file follows the structure `### ROLE`, `### PERSONALITY`, `### RULES`, `### OUTPUT FORMAT`, `### SAFETY`, `### NOTE`. The directive is inserted after `### PERSONALITY` and before `### RULES`, using a consistent `### SILENT MODE` heading. The directive text is copied verbatim from `RULE_31_SILENT` in `src/memory/prompts.js:58` to ensure exact parity with the orchestrator.

**Decision: Add the unit test to `tests/unit/agentDefinitions.test.js`.**
This existing test file already validates agent definitions and loads all 12 subagent prompts via `getAllAgents()`. A new test asserts each subagent prompt contains the silent-mode directive in the correct position (after persona/role, before rules).

## Risks / Trade-offs

- [Directive text drift] → Copy the directive verbatim from `RULE_31_SILENT` and add a test asserting the exact text is present in all 12 files.
- [Missed prompt file] → Add a test that iterates all 12 expected agent names and asserts the directive is present in each; grep count verification returns 12.
- [Section ordering breakage] → Insert the directive between `### PERSONALITY` and `### RULES` in every file, preserving existing ordering; test asserts the directive appears after `### PERSONALITY` and before `### RULES`.
