# Proposal

## Why

PRs created by the `create-feature` → `commit-push` pipeline omit the `Closes #<issue>` line, so the source issue stays open after its PR merges. This happened on issues #2676 and #2682. The worktree-aware `create-feature/references/commit-push.md` has no `Closes`/`ISSUE_ID` handling at all, so the `Closes` logic in the standalone `commit-push/SKILL.md` is bypassed.

## What Changes

- Add a `## Related Issues` section with a `Closes #<issue>` placeholder to `.github/PULL_REQUEST_TEMPLATE.md`, making the `Closes` line a structural part of every PR body.
- Add `ISSUE_ID` handling to `.skills/create-feature/references/commit-push.md`: when `ISSUE_ID` is set, append `Closes #<ISSUE_ID>` to the PR body file before creating the PR, mirroring the standalone `commit-push/SKILL.md` logic.
- Add a unit test verifying that when `ISSUE_ID` is set, the PR body includes `Closes #<ISSUE_ID>`.

## Capabilities

### New Capabilities

None. This is a tooling/docs change with no application behavior change.

### Modified Capabilities

None. No spec-level behavior changes.

## Non-goals

- Not changing the standalone `commit-push/SKILL.md` (it already handles `ISSUE_ID`).
- Not changing any application runtime behavior.

## Impact

- `.github/PULL_REQUEST_TEMPLATE.md`
- `.skills/create-feature/references/commit-push.md`
- Test suite additions
