# Tasks

## 1. System Prompt Completion-Verification Rules

- [x] 1.1 Add a completion-verification rule to `prompts/SYSTEM_PROMPT.md` stating that a completion claim requires verified artifact state, not a successful tool run, and that the agent reports only what was verified. Verify by reading the rule back in the file.
- [x] 1.2 Amend rule 3.2 so its "do not over-verify" caveat explicitly does not apply to completion claims. Verify by reading the amended rule back.
- [x] 1.3 Extend rule 4.3's verification requirement from code claims to completion and artifact claims. Verify by reading the extended rule back.
- [x] 1.4 Add a contradiction handler rule: when a completion claim is contradicted, re-read the source of truth before responding; never reason from prior output. Verify by reading the rule back.
- [x] 1.5 Gate the OUTPUT FORMAT `**Status:** completed` field to require verified artifact state. Verify by reading the OUTPUT FORMAT section back.

## 2. Subagent Success Lines

- [x] 2.1 Redefine the `**Success:**` line in all 12 `prompts/*.md` subagent files from "produces X" to "produces X and verifies X exists where the user expects it." Verify by grepping all 12 files for the new wording.

## 3. Skill Hardening

- [x] 3.1 Add an artifact-existence gate to `.skills/create-issue/SKILL.md` step 7 (Report), requiring read-back of each claimed artifact before printing the summary. Verify by reading the step back.
- [x] 3.2 Add a Gotcha rule to `.skills/create-issue/SKILL.md` scoping verification to the artifact the user's request references. Verify by reading the Gotchas section back.

## 4. Regression Test

- [ ] 4.1 Add `tests/unit/skill_report_accuracy.test.js` asserting a multi-artifact pipeline's completion report fails when any claimed artifact is missing or empty. Verify by running the test file.

## 5. Verification

- [ ] 5.1 Run `npm run test`, `npm run lint`, and `npm run coverage` to confirm no regressions. Verify all three commands pass.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
