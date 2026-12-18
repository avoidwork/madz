# Tasks

## 1. Orchestrator Rule

- [x] 1.1 Add rule 4.8 "Execute directives without second-guessing" to `prompts/SYSTEM_PROMPT.md` under JUDGMENT & ENGAGEMENT, positioned after rule 4.7, and verify the rule text is present and numbered 4.8

## 2. Subagent Directive

- [x] 2.1 Add a `DIRECTIVE_EXECUTION_INSTRUCTION` constant to `src/agent/agentDefinitions.js` and append it unconditionally in `createAgentDefinition()` after the scope-discipline directive, and verify the constant is declared and appended
- [x] 2.2 Add a test in `tests/unit/agentDefinitions.test.js` asserting the directive-execution directive is present in every subagent systemPrompt, and verify the test passes

## 3. Verification

- [x] 3.1 Run the agentDefinitions unit test and the lint check, and verify they pass with no errors
