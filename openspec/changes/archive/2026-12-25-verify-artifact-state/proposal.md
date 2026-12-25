# Proposal

## Why

The agent reports work as complete based on a successful tool run or its own prior output, rather than on the verified state of the deliverable, and defends its prior report when contradicted instead of re-checking the source of truth. The root cause is a false-completion signal the prompt layer actively reinforces: the model is rewarded for producing a confident, self-contained completion report, not for the work being done. This is an integrity issue — a user or automation acting on an unverified "done" claim can deploy unreviewed work.

## What Changes

- Add a completion-verification rule to `prompts/SYSTEM_PROMPT.md`: a completion claim requires verified artifact state, not a successful tool run; report only what was verified.
- Amend rule 3.2 so its "do not over-verify" caveat explicitly does not apply to completion claims.
- Extend rule 4.3's verification requirement from code claims to completion and artifact claims.
- Add a contradiction handler: when a completion claim is contradicted, re-read the source of truth before responding; never reason from prior output.
- Gate the OUTPUT FORMAT `**Status:** completed` field to require verified artifact state.
- Redefine the `**Success:**` line in all 12 `prompts/*.md` subagent files from "produces X" to "produces X and verifies X exists where the user expects it."
- Add an artifact-existence gate to `.skills/create-issue/SKILL.md` step 7 (Report), requiring read-back of each claimed artifact before printing the summary.
- Add a Gotcha rule to `.skills/create-issue/SKILL.md` scoping verification to the artifact the user's request references.
- Add a regression test `tests/unit/skill_report_accuracy.test.js` asserting a multi-artifact pipeline's completion report fails when any claimed artifact is missing or empty.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `system-prompt`: The system prompt gains a completion-verification rule, a contradiction handler, an amended rule 3.2 caveat, an extended rule 4.3, and a gated OUTPUT FORMAT `**Status:** completed` field. The subagent `**Success:**` lines in the 12 `prompts/*.md` files are redefined to require verified artifact state.

## Impact

- `prompts/SYSTEM_PROMPT.md` — new and amended rules.
- `prompts/CODING.md`, `CODE_REVIEW.md`, `SECURITY_AUDIT.md`, `DOCUMENTATION.md`, `PERFORMANCE.md`, `SEO_ANALYST.md`, `RESEARCH.md`, `TESTING.md`, `TRANSLATOR.md`, `DEBUG.md`, `TEXT_EDITOR.md`, `SEARCH.md` — `**Success:**` lines redefined.
- `.skills/create-issue/SKILL.md` — step 7 artifact-existence gate and a Gotcha rule.
- `tests/unit/skill_report_accuracy.test.js` — new regression test.

## Non-goals

- No change to the code-claim verification behavior in rule 4.3 beyond extending it to completion/artifact claims.
- No change to the other skill files' verification patterns beyond the create-issue skill.
- No change to the underlying tooling or harness behavior.
