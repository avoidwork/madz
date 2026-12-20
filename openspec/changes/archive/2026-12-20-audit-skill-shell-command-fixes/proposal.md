# Proposal

## Why

The `audit-skill` Agent Skill (`.skills/audit-skill/SKILL.md`) contains two shell commands in its Execution workflow that produce incorrect results when run in the madz container. Step 5's reference-validation command reports a false positive from the literal `[text](path)` example in the skill body, and Step 3's code-block count breaks with "sh: Illegal number" when a SKILL.md has no fenced code blocks. Both defects make the skill's own self-audit unreliable.

## What Changes

- Fix the Step 5 file-reference validation command so it only validates references pointing into the skill's own directories (`references/`, `assets/`, `scripts/`) and ignores example/illustrative links, eliminating the `BROKEN: path` false positive.
- Fix the Step 3 code-block count command so `BLOCK_COUNT` stays a single integer when `grep -c` finds no fence lines, and guard the arithmetic so a zero/empty count yields a safe result (0 code blocks) instead of "sh: Illegal number".

## Capabilities

### New Capabilities

None. This is a docs-only change to a skill file; no spec-level system behavior changes.

### Modified Capabilities

None. `skip_specs: true` is set in `.openspec.yaml` because no spec-level behavior changes.

## Impact

- **Files modified**: `.skills/audit-skill/SKILL.md` (Execution section, Step 3 and Step 5 shell commands).
- **Dependencies**: None. No runtime code, no tests, no package changes.
- **Non-goals**: No refactor of the audit logic; no changes to the 10 audit categories; no changes to other skills.

## Non-goals

- Not refactoring the audit logic or the 10 category checks.
- Not changing any other skill's SKILL.md.
- Not adding tests or dependencies.
