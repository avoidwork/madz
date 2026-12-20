# Tasks

## 1. Fix Step 5 reference validation

- [ ] 1.1 Update the Step 5 file-reference validation command in `.skills/audit-skill/SKILL.md` to filter extracted references so only those beginning with `references/`, `assets/`, or `scripts/` are validated. Verify by running the command against the audit-skill's own SKILL.md and confirming no `BROKEN: path` false positive is emitted for the `[text](path)` example.

## 2. Fix Step 3 code-block count

- [ ] 2.1 Update the Step 3 code-block count command in `.skills/audit-skill/SKILL.md` to use `|| true` so `BLOCK_COUNT` stays a single integer when `grep -c` finds no fence lines, and guard the arithmetic so a zero/empty count yields a safe result. Verify by running the command against a SKILL.md with no fenced code blocks and confirming it prints `Code blocks: 0` without an "Illegal number" error.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
