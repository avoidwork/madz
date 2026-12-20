# Tasks

## 1. Update update-semver changelog generation

- [x] 1.1 Modify `.skills/update-semver/SKILL.md` Step 7 so the changelog generation passes explicit `--commit-url`, `--issue-url`, `--merge-url`, and `--compare-url` templates derived from the repository's `origin` remote (`GH_REPO`), and verify the edited Step 7 renders the URL templates correctly.
- [x] 1.2 Verify the changelog generation produces a full changelog (with commit and PR references) when run with the URL templates, independent of the worktree's git remote, by running `npm run changelog` with the templates and confirming non-empty entries.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
