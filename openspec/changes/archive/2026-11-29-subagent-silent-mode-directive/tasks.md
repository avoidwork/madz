# Tasks

## 1. Add silent-mode directive to subagent prompts

- [x] 1.1 Insert the `### SILENT MODE` section with the canonical `RULE_31_SILENT` directive text after the `### PERSONALITY` section and before the `### RULES` section in each of the 12 subagent prompt files under `prompts/` (CODING.md, SEARCH.md, DEBUG.md, CODE_REVIEW.md, RESEARCH.md, TESTING.md, DOCUMENTATION.md, SECURITY_AUDIT.md, PERFORMANCE.md, TEXT_EDITOR.md, SEO_ANALYST.md, TRANSLATOR.md). Verify with `grep -l "Remain silent while working" prompts/*.md | grep -v SYSTEM_PROMPT | wc -l` returning 12.
- [x] 1.2 Confirm the directive lands between `### PERSONALITY` and `### RULES` in every file, preserving existing section ordering. Verify by inspecting each file's section order.

## 2. Add unit test

- [x] 2.1 Add a unit test to `tests/unit/agentDefinitions.test.js` asserting each of the 12 subagent prompts contains the silent-mode directive in the correct position (after persona/role, before rules). Verify `npm run test` passes.

## 3. Verify

- [ ] 3.1 Run `npm run lint` and `npm run coverage` and verify no regressions.
