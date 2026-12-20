# Tasks

## 1. PR Template

- [x] 1.1 Add a `## Related Issues` section with a `Closes #<issue>` placeholder to `.github/PULL_REQUEST_TEMPLATE.md` and verify the file contains the section

## 2. Commit-Push Reference

- [x] 2.1 Add `ISSUE_ID` handling to `.skills/create-feature/references/commit-push.md` so that when `ISSUE_ID` is set, `Closes #<ISSUE_ID>` is appended to the PR body file before `gh pr create`, and verify the reference contains the guarded append logic

## 3. Tests

- [x] 3.1 Add a unit test verifying that when `ISSUE_ID` is set, the PR body includes `Closes #<ISSUE_ID>`, and verify the test passes

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
