---
name: scan-issues
description: Scans GitHub for open issues labeled 'approved' (excluding those also labeled 'in progress'), processes the 5 oldest sequentially via fix-issue, recovers incomplete subagent runs in-line, sets squash auto-merge on audit pass, checks out main and pulls after each merge, and resolves merge conflicts. Runs hourly.
license: BSD 3-Clause
compatibility: Requires gh CLI authenticated with a GitHub repo. Must be run from a git project root.
metadata:
  agent: coding
---

# Scan & Fix Issues

> **⚠️ EXECUTION RULE:** Every code block in this skill is a shell command to **execute**. Do not print them as text, explain them, or treat them as examples — run them directly.

> **⚠️ WORKTREE SCOPING RULE (CRITICAL):** Each code block in this skill runs in a **fresh shell invocation**. A `cd` in one block does **NOT** persist to the next. Never assume you are still in the worktree. Every command that touches a worktree (git, openspec, npm) MUST be explicitly scoped to `$WORKTREE_PATH`:
> - **Worktree create & remove MUST go through the `git` tool's `worktree` action** (`action: "worktree"`, `sub: "add"` / `sub: "remove"`), never through a raw shell command via the `process` tool. The `git` tool is what sets and clears the worktree-scoped cwd; bypassing it via `process` leaves the cwd pointing at the main repo and every subsequent path resolves wrong.
> - For all other git commands, use `git -C "$WORKTREE_PATH" <command>` (this does NOT apply to `worktree add`/`remove`, which are handled by the `git` tool as above).
> - For openspec/npm/other tools: prefix with `cd "$WORKTREE_PATH" && <command>`.
> - Before any git/openspec/npm command, confirm the target: `git -C "$WORKTREE_PATH" rev-parse --show-toplevel` must print `$WORKTREE_PATH`. If it does not, abort — you are about to operate on the wrong repository.
> - **Never** run `git checkout`, `git add`, `git commit`, `git push`, `git reset`, or `git config` against the main repo (`$PROJECT_ROOT`) after a worktree is created. All worktree work happens in the worktree only.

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
# MAX_ISSUES is the number of oldest approved issues to process per run.
# Default to 5; override via env or chain input (e.g., MAX_ISSUES=10).
MAX_ISSUES="${MAX_ISSUES:-5}"
gh issue list --state open --label approved --search '-label:"in progress" sort:created-asc' --limit "$MAX_ISSUES" --json number,title,url,labels --repo "$REPO"
```

This pushes the filtering to the GitHub API — only issues with `approved` but **not** `in progress` are returned. No client-side `jq` filtering needed. The `sort:created-asc` search qualifier returns the **oldest** issues first, and `--limit "$MAX_ISSUES"` caps the queue at the **oldest `MAX_ISSUES`** so a run never exhausts resources.

If no issues match, report `No approved, unassigned issues found.` and exit cleanly.

### 3. Parse Results

Extract each issue's `number`, `title`, `url`, and `labels` from the JSON array.

### 4. Process Issues

**Process issues sequentially, oldest first.** Only the **oldest `MAX_ISSUES`** approved, unassigned issues are processed per run (the scan in step 2 already sorts by creation date ascending and caps at `MAX_ISSUES`). Process them one at a time — do **not** run `fix-issue` in parallel. Worktree isolation is handled internally by `create-feature`.

For each issue (in order):

1. **Invoke fix-issue** as a chain instruction.
   This chains through the full `fix-issue` → `create-feature` pipeline. The `create-feature` skill handles worktree creation and cleanup internally.

2. **Wait for completion.** Each `fix-issue` run completes on its own before the next issue begins. Do not start the next issue until the current one finishes.

3. **Extract PR_NUMBER from fix-issue output.** The `fix-issue` chain prints `PR_NUMBER=<number>` as structured output in the conversation history. Read it from there — do not attempt to grep a shell variable.

   Add a reusable capture pattern to extract `PR_NUMBER` from the conversation history after `fix-issue` completes:

   ```bash
   # PR_NUMBER is read from the conversation context, not a shell variable.
   # The chained skill prints a line like: PR_NUMBER=42
   # Substitute the actual number read from the conversation here.
   PR_NUMBER="<PR_NUMBER_VALUE>"
   if [ -z "$PR_NUMBER" ]; then
     echo "WARNING: Could not capture PR_NUMBER from fix-issue output. Issue may have been skipped."
   else
     echo "PR_NUMBER=$PR_NUMBER"
   fi
   ```

   If `PR_NUMBER` is empty, the issue was skipped or the pipeline didn't create a PR — log it and continue.

4. **If fix-issue succeeds:** Log the issue number and PR number.

5. **If fix-issue fails or returns incomplete:** Do not simply skip. Run the Subagent Recovery procedure (section 5) to audit where the work left off and complete it in-line. Only if recovery is not possible should the issue be skipped and the queue continue. Never abort the queue over a single failure.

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

### 5. Subagent Recovery (Incomplete fix-issue Runs)

The `fix-issue` → `create-feature` pipeline runs as a subagent. A subagent can fail to complete its work — timeout, context limit, crash, or silent termination — leaving the issue in a partial state. When a `fix-issue` invocation does not return a completed pipeline (no `PR_NUMBER`, or a PR that is visibly incomplete), the orchestrator must **recover the work itself** rather than re-dispatching.

**Recovery rule:** The orchestrator does **not** re-invoke `fix-issue` as a subagent. Once it has determined where the subagent left off, the orchestrator performs **all remaining steps of the pipeline in-line**, using its own tools, to bring the work to completion. Re-dispatching a subagent that already failed risks repeating the same failure.

#### 5.1 Detect an Incomplete Run

A `fix-issue` run is incomplete if any of the following is true:
- No `PR_NUMBER` was captured from the fix-issue output (the pipeline did not reach PR creation).
- The subagent reported a timeout, crash, context-limit, or otherwise terminated without a final report.
- The subagent returned, but the work is visibly incomplete (see 5.2).

#### 5.2 Audit Where the Work Left Off

The orchestrator inspects the actual state on disk and on GitHub to determine the furthest completed step. First, derive the worktree and change variables from the actual state — they are not defined elsewhere in this skill:

```bash
# Derive the worktrees directory and the session worktree path from the repo root.
PROJECT_ROOT=$(git rev-parse --show-toplevel)
WORKTREES_DIR="$(dirname "$PROJECT_ROOT")/$(basename "$PROJECT_ROOT").worktrees"

# Find the most recent session worktree (if any).
WORKTREE_PATH=$(ls -dt "${WORKTREES_DIR}"/*/ 2>/dev/null | head -1 | sed 's:/$::')
WORKTREE_PATH="${WORKTREE_PATH:-}"

# Derive the change name from the worktree's openspec changes directory, if present.
CHANGE_NAME=""
if [ -n "$WORKTREE_PATH" ] && [ -d "$WORKTREE_PATH/openspec/changes" ]; then
  CHANGE_NAME=$(ls -1 "$WORKTREE_PATH/openspec/changes" 2>/dev/null | grep -v '^archive$' | head -1)
fi
```

Then check, in order:

1. **Issue state.** Is the issue still labeled `in progress`? Does an open PR reference it?
   ```bash
   gh issue view "$ISSUE_NUM" --json labels,state --repo "$REPO"
   gh pr list --state open --search "#$ISSUE_NUM" --json number,url --repo "$REPO"
   ```

2. **Worktree.** Does a session worktree exist in the sibling worktrees directory?
   ```bash
   ls -d "${WORKTREES_DIR}"/*/ 2>/dev/null
   ```
   A worktree that exists but has no feature branch, or an empty/partial checkout, indicates the run stopped early.

3. **OpenSpec change.** Does `openspec/changes/<change>/` exist, and which artifacts are present (proposal.md, design.md, tasks.md, specs/)?
   ```bash
   ls -la "$WORKTREE_PATH/openspec/changes/" 2>/dev/null
   ```

4. **Task progress.** In `tasks.md`, which tasks are marked `[x]` vs `[ ]`? This is the primary signal of implementation progress.
   ```bash
   grep -c '^- \[x\]' "$WORKTREE_PATH/openspec/changes/$CHANGE_NAME/tasks.md" 2>/dev/null
   grep -c '^- \[ \]' "$WORKTREE_PATH/openspec/changes/$CHANGE_NAME/tasks.md" 2>/dev/null
   ```

5. **PR state.** Does the PR exist? Is it mergeable? Does it carry an audit comment with `## Verdict`?
   ```bash
   gh pr view "$PR_NUMBER" --json state,mergeable --repo "$REPO"
   gh api "repos/$REPO/issues/$PR_NUMBER/comments" --jq '[.[] | select(.body | contains("## Verdict"))] | last | .body' --repo "$REPO"
   ```

#### 5.3 Determine Next Steps

Map the audit to a recovery decision:

| Audit finding | Decision |
|---|---|
| No worktree, no PR, no openspec change | **Restart in-line.** The subagent did not begin. The orchestrator runs the full pipeline itself. |
| Worktree exists, openspec change exists, tasks incomplete, no PR | **Continue.** Resume implementation in the existing worktree. |
| PR exists, tasks complete, no audit comment | **Continue.** Run the audit, post the audit comment, then auto-merge. |
| PR exists, audit comment present | **Continue.** Proceed to merge-conflict resolution and auto-merge. |
| Inconsistent state (e.g., PR exists but tasks incomplete, or worktree corrupted) | **Restart in-line.** Clean up the partial work and run the pipeline fresh. |

Use the `decision` tool to judge ambiguous cases:

```
Question: "Should the orchestrator continue the incomplete fix-issue work or restart it in-line?"
Type: choice
Options: continue, restart
Criteria:
  continue = the work is substantially complete; only the remaining pipeline steps are left
  restart  = the work is incomplete or inconsistent; a clean re-run is more reliable
```

#### 5.4 Orchestrator Executes Remaining Steps In-Line

The orchestrator completes the pipeline itself. It does **not** re-dispatch to a subagent. The remaining steps are the ones from the `create-feature` pipeline that the audit shows are not yet done:

- **If restarting:** Clean up any partial worktree/PR, then run the full `create-feature` pipeline in-line (synthesize goals → propose → implement → test → PR → audit → archive).
- **If continuing:** Take over the existing worktree and PR, and execute only the steps that remain:
  - Implement remaining tasks from `tasks.md` (marking them `[x]`).
  - Commit and push implementation code to the PR.
  - Verify the app starts.
  - Audit results against goals/specs.
  - Archive the OpenSpec change.
  - Update the PR title/description.
  - Post the audit comment.
  - Poll the PR and address CI/review feedback. (This is the orchestrator's job — the `create-feature` subagent never polls; see create-feature Step 12.5.)
  - Clean up the worktree.

The orchestrator uses its own file, git, and gh tools for these steps. It must not leave the worktree or temp files behind (see create-feature Step 14).

#### 5.5 Report the Recovery

In the final report, label the issue with its recovery outcome:
- `recovered (continued)` — the orchestrator resumed the subagent's work and completed it.
- `recovered (restarted)` — the orchestrator discarded the partial work and re-ran the pipeline in-line.
- `failed` — recovery was not possible; the issue remains for a future scan.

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

3. **Set squash auto-merge immediately after the audit comment is posted, on a pass.** If the `decision` tool judged the audit a pass (or the prose fallback read it as a pass), enable auto-merge with squash **right away** — do not wait for CI/CD to complete first. Set it and wait for the PR to merge on its own; auto-merge will hold until CI passes and then merge. Setting it early means the merge happens as soon as the checks are green, rather than only after a separate poll-and-wait cycle:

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

   **Set & wait, don't wait-then-set.** Once auto-merge is enabled, do not poll for CI completion before enabling it — that is the wrong order. Enable it on the positive verdict, then let GitHub merge the PR automatically when the required checks pass. If the PR is not yet mergeable (e.g., a conflict), resolve it (section 7) and the auto-merge will proceed.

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

   git -C "$PROJECT_ROOT" fetch origin "$PR_BRANCH" "$DEFAULT_BRANCH"

   # Create the worktree through the git tool's worktree action (sub: "add",
   # path: "$WORKTREE_PATH", branch: "origin/$PR_BRANCH") — NOT via raw shell.
   # The git tool is what sets the worktree-scoped cwd; bypassing it via the
   # process tool leaves the cwd pointing at the main repo.

   # VERIFY the worktree is the intended target before any further work.
   WORKTREE_TOPLEVEL=$(git -C "$WORKTREE_PATH" rev-parse --show-toplevel)
   if [ "$WORKTREE_TOPLEVEL" != "$WORKTREE_PATH" ]; then
     echo "ERROR: Worktree top-level '$WORKTREE_TOPLEVEL' does not match '$WORKTREE_PATH'. Aborting."
     exit 1
   fi
   ```

3. **Merge the default branch into the PR branch.** Use `--no-commit` so the merge is staged but not committed, letting the same commit step handle both the clean and conflicted cases:
   ```bash
   git -C "$WORKTREE_PATH" merge --no-commit "origin/$DEFAULT_BRANCH"
   ```

4. **Resolve conflicts.** If the merge reports conflicts, resolve them manually:
   - Inspect each conflicted file: `git -C "$WORKTREE_PATH" status` lists them.
   - Edit each file to keep the correct changes, removing conflict markers (`<<<<<<<`, `=======`, `>>>>>>>`).
   - Stage the resolved files: `git -C "$WORKTREE_PATH" add <file>`.

5. **Commit and push.** Once the merge is complete (clean or resolved) and staged:
   ```bash
   git -C "$WORKTREE_PATH" commit --no-edit
   git -C "$WORKTREE_PATH" push origin "HEAD:refs/heads/$PR_BRANCH"
   ```

6. **Verify.** Confirm the PR is now mergeable:
   ```bash
   gh pr view "$PR_NUMBER" --json mergeable --jq '.mergeable' --repo "$REPO"
   ```
   If it reports `MERGEABLE`, the PR can merge. If it still reports `CONFLICTING`, repeat the resolution steps or report the unresolved conflict.

7. **Clean up the worktree.** Return to the original directory and remove the worktree through the `git` tool's `worktree` action (`sub: "remove"`, `path: "$WORKTREE_PATH"`, `force: true`) — never via `rm -rf` through the `process` tool, since the `git` tool is what clears the worktree-scoped cwd.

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
- **fix-issue failure on individual issue:** Run the Subagent Recovery procedure (section 5) to complete the work in-line. Only if recovery is not possible, log it, skip it, and continue with the next. Never abort the entire queue over a single failure.

## Gotchas

- **The audit comment must contain `## Verdict`.** Section 6 selects the audit comment by filtering for `## Verdict`, which `create-feature` Step 9 guarantees. If you change the audit-comment format in `create-feature`, update this filter to match.
- **The issue cap is parameterized.** `--limit "$MAX_ISSUES"` in the scan command and the "oldest `MAX_ISSUES`" wording in section 4 are the same value, both driven by the `MAX_ISSUES` parameter (default 5). If you change the default, change it in one place.
- **`$CONVERSATION_HISTORY` is not a real environment variable.** The PR_NUMBER capture patterns reference it as a placeholder. The agent running the skill substitutes the actual conversation text when executing the command — do not treat it as a shell variable you can echo.
- **Auto-merge is gated on the audit, not on PR creation.** A PR is only auto-merged when the audit passes. Do not enable auto-merge unconditionally after `fix-issue` creates a PR.
- **Recovery is the orchestrator's job, not a re-dispatch.** When a fix-issue subagent fails to complete, the orchestrator audits where it left off and executes all remaining pipeline steps in-line (section 5). Do not re-invoke fix-issue as a subagent — it already failed once and will likely fail again.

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
  fix-issue subagent timed out after 60 minutes without a final report.
  Auditing where the work left off...
    Worktree found: madz.worktrees/4e2a4546deb10720
    OpenSpec change present, tasks 3/5 complete, no PR yet.
  Decision: continue in-line.
  Orchestrator resuming implementation in the existing worktree...
    Implemented remaining 2 tasks, committed and pushed.
    Audit passed — posting audit comment.
    Auto-merge (squash) verified for PR #103.

Scan complete.
✅ Fixed: #42 — "Crash on empty input" (PR #101, auto-merged)
✅ Fixed: #57 — "Missing error boundary" (PR #102, PR open — audit did not pass)
✅ Fixed: #89 — "Auth timeout race" (PR #103, auto-merged, recovered (continued))

Total scanned: 3
Success: 3
Failed: 0
```

---
