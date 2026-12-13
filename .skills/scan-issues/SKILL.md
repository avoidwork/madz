---
name: scan-issues
description: Scans GitHub for open issues labeled 'approved' (excluding those also labeled 'in progress'), processes the 5 oldest sequentially via fix-issue, sets squash auto-merge on audit pass, checks out main and pulls after each merge, and resolves merge conflicts. Runs hourly.
license: BSD 3-Clause
compatibility: Requires gh CLI authenticated with a GitHub repo. Must be run from a git project root.
metadata:
  agent: coding
---

# Scan & Fix Issues

> **⚠️ EXECUTION RULE:** Every code block in this skill is a shell command to **execute**. Do not print them as text, explain them, or treat them as examples — run them directly.

An autonomous issue scanner and fixer. Finds approved, unassigned issues and processes them through the `fix-issue` pipeline. Worktree isolation is handled internally by `create-feature`.

## Workflow

### 1. Determine Repository

Capture the project root and extract the repo from the git remote — never hardcode paths:

```bash
PROJECT_ROOT=$(git rev-parse --show-toplevel)
GIT_REMOTE=$(git remote get-url origin 2>/dev/null)
if [ -z "$GIT_REMOTE" ]; then
  echo "ERROR: No git remote 'origin' found. Can't determine repository."
  exit 1
fi

if echo "$GIT_REMOTE" | grep -q '^git@'; then
  REPO=$(echo "$GIT_REMOTE" | sed 's/.*@[^:]*:\(.*\)\.git$/\1/')
  if [ -z "$REPO" ]; then
    REPO=$(echo "$GIT_REMOTE" | sed 's/.*@[^:]*:\(.*\)$/\1/')
  fi
elif echo "$GIT_REMOTE" | grep -q 'github\.com'; then
  REPO=$(echo "$GIT_REMOTE" | sed 's/.*github\.com[/:]\(.*\)\.git$/\1/')
  if [ -z "$REPO" ]; then
    REPO=$(echo "$GIT_REMOTE" | sed 's/.*github\.com[/:]\(.*\)$/\1/')
  fi
else
  echo "ERROR: Could not parse repository from remote '$GIT_REMOTE'."
  exit 1
fi

# Validate REPO is non-empty and contains a slash (owner/repo format)
if [ -z "$REPO" ] || ! echo "$REPO" | grep -q '/'; then
  echo "ERROR: Parsed repository '$REPO' does not look like 'owner/repo'. Check remote URL."
  exit 1
fi
```

### 2. Scan for Issues

```bash
gh issue list --state open --label approved --search '-label:"in progress" sort:created-asc' --limit 5 --json number,title,url,labels --repo "$REPO"
```

This pushes the filtering to the GitHub API — only issues with `approved` but **not** `in progress` are returned. No client-side `jq` filtering needed. The `sort:created-asc` search qualifier returns the **oldest** issues first, and `--limit 5` caps the queue at the **5 oldest** so a run never exhausts resources.

> **Note:** `gh issue list` has no `--sort` or `--order` flags — those are invalid. Sorting is done via the search query qualifier (`sort:created-asc`), which is what the command above uses.

If no issues match, report `No approved, unassigned issues found.` and exit cleanly.

### 3. Parse Results

Extract each issue's `number`, `title`, `url`, and `labels` from the JSON array.

### 4. Process Issues

**Process issues sequentially, oldest first.** Only the **5 oldest** approved, unassigned issues are processed per run (the scan in step 2 already sorts by creation date ascending and caps at 5). Process them one at a time — do **not** run `fix-issue` in parallel. Worktree isolation is handled internally by `create-feature`.

For each issue (in order):

1. **Invoke fix-issue** as a chain instruction.
   This chains through the full `fix-issue` → `create-feature` pipeline. The `create-feature` skill handles worktree creation and cleanup internally.

2. **Wait for completion.** Each `fix-issue` run completes on its own before the next issue begins. Do not start the next issue until the current one finishes.

3. **Extract PR_NUMBER from fix-issue output.** The `fix-issue` chain prints `PR_NUMBER=<number>` as structured output in the conversation history. Read it from there — do not attempt to grep a shell variable.

   Add a reusable capture pattern to extract `PR_NUMBER` from the conversation history after `fix-issue` completes:

   ```bash
   # Capture PR_NUMBER from the conversation history (last occurrence wins)
   PR_NUMBER=$(echo "$CONVERSATION_HISTORY" | sed -n 's/^PR_NUMBER=\([0-9]\{1,\}\)$/\1/p' | tail -1)
   if [ -z "$PR_NUMBER" ]; then
     echo "WARNING: Could not capture PR_NUMBER from fix-issue output. Issue may have been skipped."
   else
     echo "PR_NUMBER=$PR_NUMBER"
   fi
   ```

   If `PR_NUMBER` is empty, the issue was skipped or the pipeline didn't create a PR — log it and continue.

4. **If fix-issue succeeds:** Log the issue number and PR number.

5. **If fix-issue fails:** Log the error, skip the issue, and continue with the next. Never abort the queue over a single failure.

6. **Checkout `main` and pull after the PR is merged.** Before starting the next ticket (if there is one), ensure the working repo is on `main` and up to date with the merged PR. This prevents the next `fix-issue` → `create-feature` run from building on a stale base. Only perform this step when the current PR has actually been merged (auto-merge completed per section 6) and there is a next issue to process:

   **This must run in the main repository checkout, not in a worktree.** The `fix-issue` → `create-feature` pipeline creates and cleans up isolated worktrees internally; those are throwaway checkouts for a single feature and must never be the target of this step. Run the commands from the primary project root (the main repo checkout, e.g. the directory `git rev-parse --show-toplevel` returns when no worktree is active), not from inside any worktree. Switching branches or pulling inside a worktree would corrupt the worktree's own branch state and does nothing to refresh the main checkout that the next run builds on.

   ```bash
   # Run from the main repository checkout, NOT from a worktree
   git checkout main
   git pull origin main
   ```

   If the PR was not merged (audit did not pass, auto-merge not enabled, or the PR is still open), skip this step — the next issue can still proceed, but note the stale base in the report.

**Rate limiting:** If GitHub API returns 403 rate limit, wait 60 seconds and retry the current issue once.

**Timeout handling:** Each fix-issue run can take 30-60 minutes (via create-feature). If a run exceeds 60 minutes, report a timeout warning but do not abort — the issue may still be processing.

### 6. PR Auto-Merge (Squash, on Audit Pass)

The `create-feature` → `commit-push` pipeline within `fix-issue` handles PR creation and posts the audit results as a comment on the PR (create-feature Step 12). After extracting `PR_NUMBER` from the fix-issue output, read that audit comment and only enable auto-merge if the audit is a **pass**.

1. **Read the audit comment** from the PR. The audit comment is the one posted by `create-feature` (Step 12). It ends with a `## Verdict` section (guaranteed by `create-feature` Step 9). Select the last comment that contains `## Verdict`:

   ```bash
   AUDIT_COMMENT=$(gh api "repos/$REPO/issues/$PR_NUMBER/comments" --jq '[.[] | select(.body | contains("## Verdict"))] | last | .body' --repo "$REPO" 2>/dev/null || true)
   ```

   If no audit comment exists (the pipeline did not reach the audit step), do not auto-merge — log it and continue.

2. **Determine if the audit is a pass.** Do not match on a literal string — LLM output varies. If the harness provides a structured-decision tool (e.g., `decision`), use it to judge whether the audit passed:

   ```
   Question: "Did the create-feature audit pass?"
   Type: noul
   State: <the audit comment's ## Verdict section, or the full audit prose>
   Criteria:
     false = the audit reported errors, missing goals, spec violations, incomplete tasks, or quality issues
     true  = the audit reported no errors, all goals fulfilled, spec-compliant, tasks complete
   Example answer: true
   ```

   The `noul` type returns a single float in [0,1] — the probability of `true`. Interpret it as: `≥ 0.6` → pass (proceed to auto-merge), `≤ 0.4` → fail (do not auto-merge), between → treat as fail and log the uncertainty. If no `decision` tool is available, fall back to reading the verdict prose directly and judging it as pass/fail.

3. **Set squash auto-merge only on a pass.** If the `decision` tool judged the audit a pass (or the prose fallback read it as a pass), enable auto-merge with squash:

   ```bash
   if [ "$AUDIT_PASS" = "true" ]; then
     gh pr merge "$PR_NUMBER" --auto --squash --repo "$REPO"

     # Verify auto-merge was enabled successfully
     AUTO_MERGE=$(gh pr view "$PR_NUMBER" --json autoMergeRequest --jq '.autoMergeRequest != null' --repo "$REPO" 2>/dev/null || true)
     if [ "$AUTO_MERGE" != "true" ]; then
       echo "WARNING: Auto-merge may not be enabled for PR #$PR_NUMBER (state: $AUTO_MERGE)."
     else
       echo "Auto-merge (squash) verified for PR #$PR_NUMBER."
     fi
   else
     echo "Audit did not pass for PR #$PR_NUMBER — not enabling auto-merge."
   fi
   ```

   Here `AUDIT_PASS` is the pass/fail judgment derived from the `decision` tool in step 2 (or the prose fallback), not a value read from a shell variable.

- If auto-merge is not available or fails, note it in the report but do not block on it.

### 7. Resolve Merge Conflicts

If a PR cannot merge because it conflicts with the default branch, resolve the conflict in an **isolated worktree** so parallel runs do not collide on the shared checkout. Each conflict resolution uses its own session ID and worktree path (same pattern as `create-feature`).

1. **Detect the conflict.** Check the PR's mergeable state:
   ```bash
   MERGEABLE=$(gh pr view "$PR_NUMBER" --json mergeable --jq '.mergeable' --repo "$REPO")
   if [ "$MERGEABLE" = "CONFLICTING" ]; then
     echo "PR #$PR_NUMBER has merge conflicts. Resolving..."
   fi
   ```

2. **Create an isolated worktree for the PR branch.** Use a unique session ID and a sibling directory so parallel runs never share a checkout:
   ```bash
   PROJECT_ROOT=$(git rev-parse --show-toplevel)
   WORKTREES_DIR="$(dirname "$PROJECT_ROOT")/$(basename "$PROJECT_ROOT").worktrees"
   mkdir -p "$WORKTREES_DIR"
   SESSION_ID=$(head -c 8 /dev/urandom 2>/dev/null | od -An -tx1 | tr -d ' \n' || echo $RANDOM$RANDOM$RANDOM)
   WORKTREE_PATH="${WORKTREES_DIR}/conflict-${SESSION_ID}"
   DEFAULT_BRANCH=$(git remote show origin | sed -n 's/.*HEAD branch: //p')
   PR_BRANCH=$(gh pr view "$PR_NUMBER" --json headRefName --jq '.headRefName' --repo "$REPO")

   git fetch origin "$PR_BRANCH" "$DEFAULT_BRANCH"
   git worktree add "$WORKTREE_PATH" "origin/$PR_BRANCH"
   cd "$WORKTREE_PATH"
   ```

3. **Merge the default branch into the PR branch.** Use `--no-commit` so the merge is staged but not committed, letting the same commit step handle both the clean and conflicted cases:
   ```bash
   git merge --no-commit "origin/$DEFAULT_BRANCH"
   ```

4. **Resolve conflicts.** If the merge reports conflicts, resolve them manually:
   - Inspect each conflicted file: `git status` lists them.
   - Edit each file to keep the correct changes, removing conflict markers (`<<<<<<<`, `=======`, `>>>>>>>`).
   - Stage the resolved files: `git add <file>`.

5. **Commit and push.** Once the merge is complete (clean or resolved) and staged:
   ```bash
   git commit --no-edit
   git push origin "HEAD:refs/heads/$PR_BRANCH"
   ```

6. **Verify.** Confirm the PR is now mergeable:
   ```bash
   gh pr view "$PR_NUMBER" --json mergeable --jq '.mergeable' --repo "$REPO"
   ```
   If it reports `MERGEABLE`, the PR can merge. If it still reports `CONFLICTING`, repeat the resolution steps or report the unresolved conflict.

7. **Clean up the worktree.** Return to the original directory and remove the worktree:
   ```bash
   cd "$PROJECT_ROOT"
   git worktree remove "$WORKTREE_PATH" --force
   ```

**Note:** Each conflict resolution runs in its own worktree with its own session ID, so parallel runs never share a checkout and never collide on the same branch. If the PR branch is already up to date with the default branch (no merge needed), `git merge --no-commit` reports "Already up to date" — skip the commit and push, then clean up.

### 8. Report

After all issues are processed, produce a structured summary:

```
Scan complete.
✅ Fixed: #42 — "Crash on empty input" (PR #101, auto-merged)
✅ Fixed: #57 — "Missing error boundary" (PR #102, PR open — audit did not pass)
❌ Skipped: #89 — "Auth timeout race" (fix-issue failed)

Total scanned: 3
Success: 2
Failed: 1
```

Label each fixed PR with its actual outcome: `auto-merged` when the audit passed and squash auto-merge was enabled, or `PR open — audit did not pass` when the audit failed and auto-merge was left off.

## Error Handling

- **No `gh` auth:** Suggest `gh auth login`.
- **API rate limit:** Wait 60 seconds, retry once. If it fails again, report the rate limit and stop.
- **Network error:** Retry once, then report.
- **fix-issue failure on individual issue:** Log it, skip it, continue with the next. Never abort the entire queue over a single failure.

## Gotchas

- **The audit comment must contain `## Verdict`.** Section 6 selects the audit comment by filtering for `## Verdict`, which `create-feature` Step 9 guarantees. If you change the audit-comment format in `create-feature`, update this filter to match.
- **The 5-issue cap is hardcoded.** `--limit 5` in the scan command and the "5 oldest" wording in section 4 are the same value. If you change one, change the other.
- **`$CONVERSATION_HISTORY` is not a real environment variable.** The PR_NUMBER capture patterns reference it as a placeholder. The agent running the skill substitutes the actual conversation text when executing the command — do not treat it as a shell variable you can echo.
- **Auto-merge is gated on the audit, not on PR creation.** A PR is only auto-merged when the audit passes. Do not enable auto-merge unconditionally after `fix-issue` creates a PR.

## Cron Schedule

This skill is designed to run hourly. When triggered via cron, execute the full workflow above without requiring user input.

## Examples

```
User: scan-issues

Agent: Determining repository... avoidwork/madz
Scanning for approved issues...
Found 3 approved, unassigned issues.

Processing issue #42 — "Crash on empty input"...
  Invoking fix-issue...
  PR created: #101
  Audit passed — enabling squash auto-merge...
  Auto-merge (squash) verified for PR #101.

Processing issue #57 — "Missing error boundary"...
  Invoking fix-issue...
  PR created: #102
  Audit did not pass — not enabling auto-merge.

Processing issue #89 — "Auth timeout race"...
  Invoking fix-issue...
  fix-issue failed: gh auth not configured

Scan complete.
✅ Fixed: #42 — "Crash on empty input" (PR #101, auto-merged)
✅ Fixed: #57 — "Missing error boundary" (PR #102, PR open — audit did not pass)
❌ Skipped: #89 — "Auth timeout race" (fix-issue failed)

Total scanned: 3
Success: 2
Failed: 1
```

---
