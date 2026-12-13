# Tasks

## 1. Update update-semver

- [ ] 1.1 Add a `WORKTREE SCOPING RULE` note to the header of `.skills/update-semver/SKILL.md` (after the `EXECUTION RULE` note) documenting the fresh-shell rule, the `git -C "$WORKTREE_PATH"` / `cd "$WORKTREE_PATH" &&` scoping convention, and the target-confirmation guard. Verify the note is present in the file.
- [ ] 1.2 Scope the pre-worktree git commands in Step 1 (the "Only checkout main" block: `git branch --show-current`, `git fetch`, `git checkout main`, `git pull`, `git status --porcelain`) to `$PROJECT_ROOT`. Verify each is `git -C "$PROJECT_ROOT" ...`.
- [ ] 1.3 Scope `git worktree add --detach "$WORKTREE_PATH" main` (line 82) to `$PROJECT_ROOT`. Verify it reads `git -C "$PROJECT_ROOT" worktree add --detach "$WORKTREE_PATH" main`.
- [ ] 1.4 Replace the bare `cd "$WORKTREE_PATH"` block (line 98) with explicit per-command scoping, and scope `git checkout -b "$BRANCH"` (line 110) to `$WORKTREE_PATH`. Verify no bare `git` command targets the worktree after creation and that `git checkout -b` is `git -C "$WORKTREE_PATH" checkout -b`.
- [ ] 1.5 Scope the cleanup `git worktree remove "$WORKTREE_PATH" --force` to `$PROJECT_ROOT`. Verify it reads `git -C "$PROJECT_ROOT" worktree remove "$WORKTREE_PATH" --force`.

## 2. Update scan-issues

- [ ] 2.1 Add a `WORKTREE SCOPING RULE` note to the header of `.skills/scan-issues/SKILL.md` (after the `EXECUTION RULE` note) documenting the fresh-shell rule, the `git -C "$WORKTREE_PATH"` / `cd "$WORKTREE_PATH" &&` scoping convention, and the target-confirmation guard. Verify the note is present in the file.
- [ ] 2.2 Scope the section 7 worktree-creation commands (`git fetch`, `git worktree add`) to `$PROJECT_ROOT`. Verify each is `git -C "$PROJECT_ROOT" ...`.
- [ ] 2.3 Replace the bare `cd "$WORKTREE_PATH"` block (lines 281-282) with explicit per-command scoping, and scope `git merge --no-commit "origin/$DEFAULT_BRANCH"` (line 286) to `$WORKTREE_PATH`. Verify it reads `git -C "$WORKTREE_PATH" merge --no-commit "origin/$DEFAULT_BRANCH"`.
- [ ] 2.4 Scope `git commit --no-edit` and `git push origin "HEAD:refs/heads/$PR_BRANCH"` (lines 296-297) to `$WORKTREE_PATH`. Verify each is `git -C "$WORKTREE_PATH" ...`.
- [ ] 2.5 Scope the cleanup `git worktree remove "$WORKTREE_PATH" --force` (line 309) to `$PROJECT_ROOT`. Verify it reads `git -C "$PROJECT_ROOT" worktree remove "$WORKTREE_PATH" --force`.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
