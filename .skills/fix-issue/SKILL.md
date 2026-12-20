---
name: fix-issue
description: Accepts a GitHub issue ID, validates approval via labels, categorizes the work, chains to /create-feature for full implementation, and comments on the issue linking to the PR.
license: BSD 3-Clause
compatibility: Requires gh CLI authenticated with the repo. Must be run from the project root.
metadata:
  agent: coding
---

# Fix Issue

> **⚠️ EXECUTION RULE:** Every code block in this skill is a shell command to **execute**. Do not print them as text, explain them, or treat them as examples — run them directly.

> **⚠️ NETWORK EGRESS RULE:** Shell commands that call `gh` (or any network service) must be executed with network egress enabled. The `restrictedProcess` tool denies network by default, so `gh` calls fail with a connection error unless `network: true` is passed.

Accepts a GitHub issue ID, validates it's approved for work, categorizes the effort, and chains to `/create-feature` for full implementation.

## Pipeline

This is an automatic pipeline. Execute each step in order without stopping for confirmation or narration. When you reach step 8, chain to `/create-feature` and wait for it to complete. Do not describe the chain — execute it.

### Step 1: Parse Input

The issue ID is provided in the command context (the text after `/fix-issue`). **Use it directly.** Do not ask the user for it. It may be provided as:
- A bare number: `42`
- With a prefix: `#42` or `issue-42`

Strip any non-numeric characters and extract the numeric ID. If no ID was provided in the command, *then* ask the user for it.

```bash
# Extract issue number from chain context (text after /fix-issue)
# The chain context is passed via CHAIN_CONTEXT env var or as $1
ISSUE_NUM="${CHAIN_CONTEXT:-$1}"
# Strip non-numeric characters (handles #42, issue-42, etc.)
ISSUE_NUM=$(echo "$ISSUE_NUM" | sed 's/[^0-9]//g')
if [ -z "$ISSUE_NUM" ]; then
  echo "ERROR: No issue number provided. Usage: fix-issue <number>"
  exit 1
fi
echo "ISSUE_NUM=$ISSUE_NUM"
```

### Step 2: Fetch Issue Details

Determine the target repository dynamically from the git remote. Never hardcode a repo name. Invoke the `git` tool with `action: "remote"`, `sub: "get-url"`, `remote: "origin"`. The result's `url` field is `GIT_REMOTE`; if `ok` is false, no git remote 'origin' was found — report the error and stop.

```bash
# GIT_REMOTE is captured from the git tool's remote get-url result (the `url` field).
# Extract owner/repo from the remote URL — handles both HTTPS and SSH.
if [ -z "$GIT_REMOTE" ]; then
  echo "ERROR: No git remote 'origin' found. Can't determine repository."
  exit 1
fi

# SSH format: git@github.com:owner/repo.git
if echo "$GIT_REMOTE" | grep -q '^git@'; then
  REPO=$(echo "$GIT_REMOTE" | sed 's/.*@[^:]*:\(.*\)\.git$/\1/')
  # Handle remote without .git suffix
  if [ -z "$REPO" ]; then
    REPO=$(echo "$GIT_REMOTE" | sed 's/.*@[^:]*:\(.*\)$/\1/')
  fi
# HTTPS format: https://github.com/owner/repo.git
elif echo "$GIT_REMOTE" | grep -q 'github\.com'; then
  REPO=$(echo "$GIT_REMOTE" | sed 's/.*github\.com[/:]\(.*\)\.git$/\1/')
  # Handle remote without .git suffix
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

```bash
ISSUE_DETAILS=$(gh issue view "$ISSUE_NUM" --json title,body,labels,state,url --repo "$REPO")
echo "$ISSUE_DETAILS"
```

**Check if issue is closed:** After fetching, inspect the `state` field. If `state` is `"CLOSED"`, stop and report: "Issue #$ISSUE_NUM is closed. No action taken."

If the issue does not exist or is inaccessible, report the error and stop.

### Step 3: Validate Approval

Inspect the `labels` array from the issue JSON.

- **If `approved` label is present:** Proceed to Step 4.
- **If `approved` is not present:** Stop. Inform the user that the issue is not approved for work. Provide the issue URL and suggest they add the label before proceeding.

```
Issue #<ID> is not approved for work.
Label "approved" not found.
URL: <url>
Please add the "approved" label before requesting implementation.
```

### Step 4: Check for Existing PR

Check whether an open PR already references this issue.

```bash
# Query GitHub for open PRs referencing this issue (title or body)
EXISTING_PR=$(gh pr list --state open --search "#$ISSUE_NUM" --json number,url --repo "$REPO" --jq '.[0] // empty')

if [ -n "$EXISTING_PR" ]; then
  PR_NUM=$(echo "$EXISTING_PR" | jq -r '.number')
  PR_URL=$(echo "$EXISTING_PR" | jq -r '.url')
  echo "Issue #$ISSUE_NUM already has an open PR: #$PR_NUM"
  echo "URL: $PR_URL"
  echo "No action taken."
  exit 0
fi
```

If an open PR is found, stop and report it. Do not proceed to Step 5.

### Step 5: Set In-Progress Label

After Step 4 passes (no open PR found), mark the issue as being worked on:

```bash
gh issue edit "$ISSUE_NUM" --add-label "in progress" --repo "$REPO" || true

# Verify the label was added successfully
LABEL_CHECK=$(gh issue view "$ISSUE_NUM" --json labels --jq '.labels[].name' --repo "$REPO" 2>/dev/null || true)
if ! echo "$LABEL_CHECK" | grep -q 'in progress'; then
  echo "WARNING: Failed to add 'in progress' label to issue #$ISSUE_NUM. Continuing."
fi
```

### Step 6: Categorize the Work

Inspect the labels for a categorization tag. Priority order:

1. `bug` — defect or unexpected behavior
2. `feature` — new capability
3. `chore` — maintenance, cleanup, refactoring
4. `docs` — documentation changes
5. `test` — test coverage improvements

If no categorization label is found, **default to `feature`** — this matches create-issue's default-to-feature rule (Step 2), so the two skills categorize consistently. Only use `bug` when the issue clearly describes a defect.

**Structured decision:** If the harness provides a structured-decision tool (e.g., `decision`), use it to categorize instead of reasoning it out manually. Pass the issue details as state.

```
Question: "What category is this issue?"
Type: choice
Options: bug, feature, chore, docs, test
Criteria:
  bug     = defect or unexpected behavior
  feature = new capability
  chore   = maintenance, cleanup, refactoring
  docs    = documentation changes
  test    = test coverage improvements
Example answer: bug
```

Interpret the returned label directly. Fall back to the priority order above if no decision tool is available.

### Step 7: Check for OpenSpec / Package Manager / Build Process

Before invoking `create-feature`, verify whether the project has the infrastructure that `create-feature` depends on:

```bash
# Check for package.json (Node.js project)
HAS_PACKAGE_JSON=false
if [ -f "package.json" ]; then
  HAS_PACKAGE_JSON=true
fi

# Check for openspec/ directory
HAS_OPENSPEC=false
if [ -d "openspec" ]; then
  HAS_OPENSPEC=true
fi

# Check for build/start scripts in package.json
HAS_BUILD_SCRIPT=false
if [ "$HAS_PACKAGE_JSON" = true ]; then
  BUILD_SCRIPTS=$(node -e "console.log(Object.keys(require('./package.json').scripts || {}))" 2>/dev/null)
  if echo "$BUILD_SCRIPTS" | grep -qE '"(start|build|test|lint|coverage)"'; then
    HAS_BUILD_SCRIPT=true
  fi
fi

echo "HAS_PACKAGE_JSON=$HAS_PACKAGE_JSON"
echo "HAS_OPENSPEC=$HAS_OPENSPEC"
echo "HAS_BUILD_SCRIPT=$HAS_BUILD_SCRIPT"
```

**If all three are absent** (`HAS_PACKAGE_JSON=false`, `HAS_OPENSPEC=false`, `HAS_BUILD_SCRIPT=false`), the project has no package manager, no OpenSpec workflow, and no build process. In this case, invoke `create-feature` with a `SKIP_OPENSPEC` directive that tells it to skip all OpenSpec-related steps (proposal, spec generation, task breakdown, archival) and proceed directly to:

1. Create the feature branch
2. Implement the fix inline
3. Run tests only if a `test` script exists in package.json (even if no build scripts, a test script may exist)
4. Commit and push
5. Create the PR
6. Post audit comment on the issue

Pass `SKIP_OPENSPEC=true` in the chain instruction to `create-feature`.

**If any of the three are present**, proceed with the normal `create-feature` invocation (full pipeline with OpenSpec).

### Step 8: Run create-feature

**This is not a description. Execute it.**

Map the categorized type to a conventional commit prefix for the branch name:

| Category | Branch Type |
|----------|-------------|
| `bug`    | `fix`       |
| `feature`| `feat`      |
| `chore`  | `chore`     |
| `docs`   | `docs`      |
| `test`   | `test`      |

Invoke the `create-feature` skill as a chain instruction (text delegation), passing the branch type via `BRANCH_TYPE` and the `SKIP_OPENSPEC` flag if applicable. Keep the instruction under 300 characters.

If `SKIP_OPENSPEC` was set in Step 7, include `SKIP_OPENSPEC=true` in the chain instruction. Otherwise, omit it.

**Wait for the invocation to complete.** Do not proceed to Step 9 until the feature implementation, testing, PR creation, and archival are all done. The `create-feature` skill handles:

- Proposal generation
- Spec design
- Task breakdown
- Todo item creation
- Implementation
- Testing
- PR creation
- Archival
- Prints structured output: `PR_NUMBER=<number>` and `PR_URL=<url>`

**Read the `PR_NUMBER` from the structured output printed by `create-feature`.** Do not attempt to grep a shell variable — the value is in the conversation history.

**Emit `ISSUE_ID=<number>` as structured output** so the downstream `commit-push` skill can add a `Closes #<ISSUE_ID>` line to the PR body. Print it alongside the PR number:

```
ISSUE_ID=$ISSUE_NUM
PR_NUMBER=<number>
PR_URL=<url>
```

**Do NOT create todo items in this skill.** Todo management is the sole responsibility of `create-feature`.

**If create-feature fails:** Remove the `in progress` label, log the error, skip Step 9 (commenting), and report the failure in the final summary. Do not attempt to recover.

```bash
# Roll back the in-progress label so the issue is not permanently locked
gh issue edit "$ISSUE_NUM" --remove-label "in progress" --repo "$REPO" || true
```

### Step 9: Comment on Issue

**Skip this step if create-feature failed.** If create-feature failed (per Step 8 error handling), do not attempt to comment — the PR was never created.

Use the `PR_NUMBER` from the structured output printed by `create-feature` in Step 8. Do not attempt to extract it from a shell variable — it is in the conversation history.

```bash
gh issue comment "$ISSUE_NUM" --repo "$REPO" --body "Fixed in #${PR_NUMBER}."
```

If the comment fails, note it in the final report but do not stop.

## Error Handling

- **Issue not found:** Report the error clearly with the provided ID.
- **Not authenticated:** Suggest running `gh auth login`.
- **Network error:** Retry once, then report the failure.
- **`/create-feature` failure:** Remove the `in progress` label, report the specific failure, and continue with what was accomplished. Never leave the queue half-done.

## Gotchas

- **Approval is mandatory.** The skill stops immediately if the issue lacks the `approved` label. Do not attempt to bypass this check.
- **Step 4 is the re-entry gate.** If an open PR referencing the issue is found, stop — do not proceed to Step 5 or create a duplicate PR.
- **PR number comes from create-feature output.** The `create-feature` skill prints `PR_NUMBER=<number>` as structured output. Read it from the conversation history.
- **Todo management is delegated.** The `create-feature` skill owns todo items. Do not create todos in this skill.
- **Label rollback on failure.** If `create-feature` fails, remove the `in progress` label so the issue is not permanently locked out of future scans.

## Example

```
User: fix-issue 123

Agent: Fetching issue #123...
  Title: "Crash on empty input"
  Labels: approved, bug
  State: open

  Issue is approved. Category: bug.

  Invoking create-feature...

  [waits for create-feature to complete]

  Commenting on issue #123 → Fixed in #126.
```