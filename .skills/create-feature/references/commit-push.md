# Commit & Push (Worktree-Aware)

> **Do not chain `commit-push`.** `commit-push` is not worktree-aware — it runs bare, unscoped git commands that resolve against the wrong repository when invoked from a worktree context, producing an orphan branch with an "initial" root commit at HEAD and a bare state in `.git/config`. All git operations in this skill go through the `git` tool, which resolves the worktree-scoped cwd automatically.

## Step 6: Commit & Push OpenSpec Files

**Purpose:** Lock the spec documents into a pull request before implementation begins.

The feature branch was already created in Step 3.5 (`${BRANCH_TYPE}/${BRANCH_NAME}`). Stage, commit, and push the OpenSpec files using the git tool:

1. **Verify the target** — Invoke the `git` tool with `action: "rev-parse"`, `flag: "--show-toplevel"`. The result must equal `$WORKTREE_PATH`. If it does not, abort.
2. **Stage and commit** — Invoke the `git` tool with `action: "commit"`, `all: true`, `noVerify: true`, `message: "docs: add $CHANGE_NAME proposal"`. The tool stages all changes and commits in the worktree.
3. **Push** — Invoke the `git` tool with `action: "push"`, `setUpstream: true`, `branch: "${BRANCH_TYPE}/${BRANCH_NAME}"`, `remote: "origin"`. The tool pushes the feature branch from the worktree.

Create the PR (or reuse an existing one) with `gh`, scoped to the repo and the feature branch:

```bash
# Determine the repo dynamically.
# Invoke the git tool with action: "remote", sub: "get-url", remote: "origin" to get the remote URL.
# Then parse it to extract owner/repo:
# GIT_REMOTE is captured from the git tool's remote get-url result (the `url` field).
if echo "$GIT_REMOTE" | grep -q '^git@'; then
  GH_REPO=$(echo "$GIT_REMOTE" | sed 's/.*@[^:]*:\(.*\)\.git$/\1/')
elif echo "$GIT_REMOTE" | grep -q 'github\.com'; then
  GH_REPO=$(echo "$GIT_REMOTE" | sed 's/.*github\.com[/:]\(.*\)\.git$/\1/')
fi

# Check for an existing PR on the feature branch.
EXISTING_PR=$(gh pr list --head "${BRANCH_TYPE}/${BRANCH_NAME}" --base main --state open --json number,url --repo "$GH_REPO" --jq '.[0] // empty')
if [ -n "$EXISTING_PR" ]; then
  PR_NUMBER=$(echo "$EXISTING_PR" | jq -r '.number')
  PR_URL=$(echo "$EXISTING_PR" | jq -r '.url')
else
  # Create the PR with the project template (Rule 5.4). Fill the template body
  # per the project rules, then create the PR scoped to the feature branch.
  # If ISSUE_ID is set, append a Closes line so the source issue auto-closes
  # when the PR merges (mirrors commit-push/SKILL.md).
  if [ -n "$ISSUE_ID" ]; then
    echo "" >> "$BODY_FILE"
    echo "Closes #$ISSUE_ID" >> "$BODY_FILE"
  fi
  PR_URL=$(gh pr create --title "docs: add $CHANGE_NAME proposal" --body-file "$BODY_FILE" --base main --head "${BRANCH_TYPE}/${BRANCH_NAME}" --repo "$GH_REPO")
  PR_NUMBER=$(echo "$PR_URL" | sed 's/.*\/pull\///')
fi
echo "PR_NUMBER=$PR_NUMBER"
echo "PR_URL=$PR_URL"
```

Write it to a file for later use in Step 12:

```bash
echo "$PR_NUMBER" > "/tmp/${SESSION_ID}-pr-number.txt"
```

If the commit or push fails, report the error and stop. Do not attempt to recover with manual git commands.

## Step 7.5: Commit & Push Implementation Code

**Purpose:** Push the code produced by `openspec-apply-change` to the open PR.

Stage, commit, and push the implementation files using the git tool:

1. **Verify the target** — Invoke the `git` tool with `action: "rev-parse"`, `flag: "--show-toplevel"`. The result must equal `$WORKTREE_PATH`. If it does not, abort.
2. **Stage** — Invoke the `git` tool with `action: "add"`, `all: true` (or `paths: [...]` for specific files). The tool stages changes in the worktree.
3. **Commit** — Invoke the `git` tool with `action: "commit"`, `message: "${COMMIT_TYPE}: ${COMMIT_SUBJECT}"`. Add `noVerify: true` when the `NO_VERIFY` flag is set or the change is docs-only.
4. **Push** — Invoke the `git` tool with `action: "push"`, `branch: "${BRANCH_TYPE}/${BRANCH_NAME}"`, `remote: "origin"`. The tool pushes from the worktree.

The PR was created in Step 6 (or already exists). The `PR_NUMBER` is read from the conversation context — it is not produced by a chained skill here.

## Step 10: Push the Archive

1. **Verify the target** — Invoke the `git` tool with `action: "rev-parse"`, `flag: "--show-toplevel"`. The result must equal `$WORKTREE_PATH`. If it does not, abort.
2. **Stage** — Invoke the `git` tool with `action: "add"`, `all: true`. The tool stages the archived change directory, any delta specs synced from the archive, and any remaining implementation fixes from Step 9.
3. **Commit** — Invoke the `git` tool with `action: "commit"`, `message: "${COMMIT_TYPE}: ${COMMIT_SUBJECT}"`. Add `noVerify: true` when the `NO_VERIFY` flag is set or the change is docs-only.
4. **Push** — Invoke the `git` tool with `action: "push"`, `branch: "${BRANCH_TYPE}/${BRANCH_NAME}"`, `remote: "origin"`. The tool pushes from the worktree.

The `PR_NUMBER` is read from the conversation context — it is not produced by a chained skill here.
