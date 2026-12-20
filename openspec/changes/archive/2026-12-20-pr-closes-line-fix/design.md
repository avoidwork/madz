# Design

## Context

See proposal.md - Why. The worktree-aware `create-feature/references/commit-push.md` builds the PR body without any `Closes`/`ISSUE_ID` handling, so the `Closes #<issue>` line is dropped. The standalone `commit-push/SKILL.md` already handles `ISSUE_ID` (lines 309-314) and appends `Closes #$ISSUE_ID` to the body file.

## Goals / Non-Goals

**Goals:**
- Make the `Closes` line a structural part of every PR body via the PR template.
- Add `ISSUE_ID` handling to the worktree-aware commit-push reference so PRs created through the create-feature pipeline carry `Closes #<ISSUE_ID>`.

**Non-Goals:**
- Changing the standalone `commit-push/SKILL.md` (already handles `ISSUE_ID`).
- Changing application runtime behavior.

## Decisions

- **Mirror the standalone logic.** Append `Closes #<ISSUE_ID>` to the PR body file when `ISSUE_ID` is set, before `gh pr create`. This is the minimal, proven approach already used by the standalone skill.
- **Add a `## Related Issues` section to the PR template.** This makes the `Closes` line structurally present. The template placeholder (`Closes #<issue>`) is filled by the PR body population logic.

## Risks / Trade-offs

- [BODY_FILE not populated before appending] → Ensure the `Closes` line is appended only after the body file is written.
- [ISSUE_ID unset] → Guard the append with `if [ -n "$ISSUE_ID" ]` so no `Closes` line is added when no issue is associated.
