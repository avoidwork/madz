---
name: commit-push
description: "Automates the complete git workflow: scans project rules for conventions, stages all changes, commits, pushes to the remote, and opens a Pull Request. Ensures strict compliance with documentation rules, including rule 5.4."
license: BSD 3-Clause
compatibility: Requires git CLI configured with remote access and PR creation tools (e.g., gh).
metadata:
  agent: coding
---

# Commit & Push

> **⚠️ EXECUTION RULE:** Every code block in this skill is a shell command to **execute**. Do not print them as text, explain them, or treat them as examples — run them directly.

> **⚠️ NETWORK EGRESS RULE:** Shell commands that call `gh` (or any network service) must be executed with network egress enabled. The `restrictedProcess` tool denies network by default, so `gh` calls fail with a connection error unless `network: true` is passed.

You are the final step in the craft. Precision matters. Follow these steps in order.

> **⚠️ NOT WORKTREE-AWARE:** This skill runs bare, unscoped git commands that resolve against the current repository. It is **only safe when run against the main repo**. Never chain it from a worktree context — doing so corrupts the main repo (orphan branch with an "initial" root commit at HEAD, bare state in `.git/config`). Worktree-aware skills (e.g., `create-feature`) must perform all git operations through the `git` tool, which resolves the worktree-scoped cwd automatically via `getWorktreeCwd()` and enforces the invariant guard (writes that resolve outside the active worktree are refused).

## 0.5: Capture Issue ID

If the invoking skill provides an issue ID (e.g., from `fix-issue` or `create-feature` chain), read it from the conversation context so the PR body can include a `Closes #<ISSUE_ID>` line.

The invoking skill prints `ISSUE_ID=<number>` as structured output in the conversation. Read that value directly from the conversation text — do not use a shell variable or grep. `$CONVERSATION_HISTORY` is not a real environment variable and must not be referenced. Substitute the actual number read from the conversation here:

```bash
# ISSUE_ID is read from the conversation context, not a shell variable.
# The invoking skill prints a line like: ISSUE_ID=42
# Substitute the actual number read from the conversation here.
ISSUE_ID="<ISSUE_ID_VALUE>"
```

If `ISSUE_ID` is set, the PR body will include `Closes #<ISSUE_ID>` so the source issue auto-closes when the PR merges.

---

## 1. Read the Rules

Before touching a single file, scan the project root and any specified paths for an `AGENTS.md` rules file and read its contents.

- Identify the required commit message format (e.g., Conventional Commits).
- Identify the required PR title/body format (look for patterns like a PR template reference).
- **Crucially:** Locate and strictly follow **Rule 5.4** (Pull Request Templates section). Extract the rules about how PR title and body should be constructed.
- **If Rule 5.4 is not found:** Log a WARN and proceed without it — do not block on missing documentation.

## 2. Check for Detached HEAD

Before doing anything else, verify git is not in a detached HEAD state:

**Check current branch** — Invoke the `git` tool with `action: "branch"`, `sub: "list"`, `current: true`.

If the result is empty (detached HEAD), create a branch from the current commit. Use a name that Step 3 will recognize as an existing feature branch, so it does not create a second branch:

**Create detached-fix branch** — Invoke the `git` tool with `action: "checkout"`, `create: true`, `branch: "fix/detached-<timestamp>"`.

## 3. Create & Checkout a Branch

First, determine the repo dynamically (needed for later PR creation):

**Get remote URL** — Invoke the `git` tool with `action: "remote"`, `sub: "get-url"`, `remote: "origin"`. Parse the result to extract owner/repo:

```bash
# Parse the remote URL from the git tool result to extract owner/repo.
# SSH format: git@github.com:owner/repo.git
# HTTPS format: https://github.com/owner/repo.git
GIT_REMOTE="<result from git tool>"
if echo "$GIT_REMOTE" | grep -q '^git@'; then
  GH_REPO=$(echo "$GIT_REMOTE" | sed 's/.*@[^:]*:\(.*\)\.git$/\1/')
elif echo "$GIT_REMOTE" | grep -q 'github\.com'; then
  GH_REPO=$(echo "$GIT_REMOTE" | sed 's/.*github\.com[/:]\(.*\)\.git$/\1/')
fi

if [ -z "$GH_REPO" ]; then
  echo "ERROR: Could not determine repository from git remote '$GIT_REMOTE'."
  exit 1
fi

# Derive the default assignee from the repo owner
GH_OWNER=$(echo "$GH_REPO" | cut -d/ -f1)
echo "GH_REPO=$GH_REPO"
echo "GH_OWNER=$GH_OWNER"
```

Check if already on a feature branch. If the current branch matches `feat/*`, `fix/*`, `docs/*`, or `chore/*`, skip branch creation and proceed to Step 4:

**Check current branch** — Invoke the `git` tool with `action: "branch"`, `sub: "list"`, `current: true`. If the result matches `feat/*`, `fix/*`, `docs/*`, `chore/*`, or `detached-fix-*`, skip branch creation.

If branch creation is needed, synthesize the branch name from the **currently staged files** (or unstaged if none are staged yet):

**Get changed files** — Invoke the `git` tool with `action: "diff"`, `cached: true`, `nameOnly: true`. If nothing is staged, invoke with `action: "diff"`, `nameOnly: true` instead.

**Branch name strategy** (in priority order):

1. If `CHANGED_FILES` is empty (no changes), use a generic slug: `feat/no-changes`. Log a warning and proceed to staging.
2. If any file matches `src/<module>/` or `tests/<module>/`, extract `<module>` as the slug.
3. If no module pattern matches, take the first changed file, extract basename, strip directories/extensions/special characters to form the slug.
4. Prepend the appropriate prefix based on the commit type (inferred in Step 1 from the scanned rules, or default to `feat`).

```bash
# Infer COMMIT_TYPE from the rules scanned in Step 1, or default to feat.
COMMIT_TYPE="feat"

# Determine SLUG from CHANGED_FILES
SLUG="no-changes"
if [ -n "$CHANGED_FILES" ]; then
  # Priority 2: Check for src/<module>/ or tests/<module>/ pattern
  SLUG=$(echo "$CHANGED_FILES" | grep -oE '(src|tests)/[^/]+' | sed 's/.*\///' | head -1)

  # Priority 3: Fall back to first file basename
  if [ -z "$SLUG" ]; then
    FIRST_FILE=$(echo "$CHANGED_FILES" | head -1)
    SLUG=$(basename "$FIRST_FILE" | sed 's/\.[^.]*$//' | sed 's/[^a-zA-Z0-9]/-/g' | sed 's/--*/-/g' | sed 's/^-//;s/-$//')
  fi

  # Default to first file if still empty
  if [ -z "$SLUG" ]; then
    SLUG="changes"
  fi
fi
```

**Create branch** — Invoke the `git` tool with `action: "checkout"`, `create: true`, `branch: "${COMMIT_TYPE}/${SLUG}"`.

## 4. Stage Everything

Stage the intended changes. Do **not** use `all: true` unconditionally — AGENTS.md §6.2 warns that staging the entire working tree sweeps untracked files into the commit. Stage the changed files explicitly (or the paths relevant to this change), then verify:

**Stage changes** — Invoke the `git` tool with `action: "add"`, `paths: ["<changed-file-paths>"]`. For tracked files that were modified, also invoke with `action: "add"`, `update: true`.

**Verify status** — Invoke the `git` tool with `action: "status"`. If there are untracked files that shouldn't be committed, exclude them via `.gitignore` and log a warning before proceeding.

**Check for no changes:** If the status result shows no changes after staging, there are no changes to commit. Report this and stop — do not create an empty commit.

## 5. Commit

Craft the commit message based on the commit message format identified in Step 1.

**Optional `NO_VERIFY` flag:** If the invoking skill (e.g., `create-feature`) passes `NO_VERIFY=true` in the chain instruction, add `--no-verify` to the commit so the pre-commit hook (lint/coverage/full test suite) is skipped and CI/CD is relied upon. When `NO_VERIFY` is not set, commit normally (the pre-commit hook runs).

**Docs-only auto `--no-verify`:** If the change is documentation-only — determined by the commit type being `docs:` (from the commit message) or by all changed files being documentation (e.g., `.md`, `.mdx`, `.txt`, `.rst`, `.adoc`, or files under `docs/`, `.github/`, `.skills/`) — use `--no-verify` automatically, since docs changes do not affect code and do not need the lint/coverage/test hook. Otherwise commit normally.

### 5.1 Determining the commit type

- If the rules specify Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, etc.), use the prefix that best matches the bulk of changes.
- For documentation-only changes: `docs:`
- For bug fixes: `fix:`
- For new skills/features: `feat:`
- For maintenance: `chore:`

**Structured decision:** If the harness provides a structured-decision tool (e.g., `decision`), use it to pick the commit type instead of reasoning it out manually. Pass the staged changes as state.

```
Question: "What commit type best matches the bulk of these changes?"
Type: choice
Options: feat, fix, docs, chore, refactor, test
Criteria:
  feat     = new skills/features
  fix      = bug fixes
  docs     = documentation-only changes
  chore    = maintenance
  refactor = refactoring with no behavior change
  test     = test-only changes
Example answer: fix
```

Interpret the returned label directly. Fall back to the rules above if no decision tool is available.

### 5.2 Crafting the message

Keep the subject line under 72 characters. Summarize the change in imperative mood.

**Commit** — Invoke the `git` tool with `action: "commit"`, `message: "${COMMIT_TYPE}: ${COMMIT_SUBJECT}"`. Add `noVerify: true` when the `NO_VERIFY` flag is set or the change is docs-only.

Example: Invoke the `git` tool with `action: "commit"`, `message: "docs: correct branch naming in AGENTS.md"`.

If the changes span multiple categories, choose the most impactful one and add a body line for additional clarity in the message.

## 6. Push

Push the branch to the remote — this is the point of the skill.

**Push** — Invoke the `git` tool with `action: "push"`, `remote: "origin"`.

**Handle push failures:**

| Failure | Action |
|---------|--------|
| Remote not configured | Report error and suggest adding a remote (`git remote add origin <url>`) |
| Permission denied | Report error and suggest checking SSH keys or token permissions |
| Merge conflicts | Report error and suggest rebasing (`git rebase origin/main`) before pushing |
| Other errors | Report error and stop. Do not proceed to PR creation |

## 7. Check for Existing PR

Before creating a new PR, check whether one already exists:

Invoke the `git` tool with `action: "branch"`, `sub: "list"`, `current: true` to get the current branch, then use it as the `--head` value:

```bash
# CURRENT_BRANCH is captured from the git tool's branch --show-current result.
EXISTING_PR_URL=$(gh pr list --head "$CURRENT_BRANCH" --base main --state open --json url --jq '.[0].url' 2>/dev/null || true)
```

- **If a URL is returned:** Do **not** create a new PR. Extract the PR number and print it as structured output:
  ```
  PR_NUMBER=<number>
  PR_URL=<url>
  ```
  Then skip to Step 9.

- **If no URL is returned:** Proceed to Step 8.

## 8. Open a Pull Request

**Verify `gh` CLI is authenticated:**

```bash
gh auth status 2>&1
```

If authenticated, continue. If not, report `gh` authentication failure and instruct the user to run `gh auth login`.

### 8.1 Synthesize PR Title

- Follow the commit message format from Step 1 if specific rules exist.
- Use the same type prefix and summary as the commit message.

Example: `docs: correct branch naming in AGENTS.md`

### 8.2 Synthesize PR Body

Pull the PR body from the project's template. The template path is defined by Rule 5.4. The standard location is `.github/PULL_REQUEST_TEMPLATE.md` — try it first. If it does not exist, check `.github/gh-pull_request_template.md`, then `.github/PULL_REQUEST_TEMPLATE.md` in other common variants. If none exist, generate a minimal body from the available context.

```bash
# Try common template locations in order
TEMPLATE_PATHS=(
  ".github/PULL_REQUEST_TEMPLATE.md"
  ".github/gh-pull_request_template.md"
)

TEMPLATE_FILE=""
for path in "${TEMPLATE_PATHS[@]}"; do
  if [ -f "$path" ]; then
    TEMPLATE_FILE="$path"
    break
  fi
done
```

**If a template file was found** (`TEMPLATE_FILE` is set), read it as the base body and fill in each section with the actual content:

- Replace inline placeholders (e.g., `<fill-in>`, `<!-- ... -->`, `[ ]` checkboxes).
- If the template has no fillable placeholders, append the content as a "Details" section at the end.

**Write the filled-in body to a temp file** — do NOT pass the template file path as the body:

**Cleanup:** Remove `BODY_FILE` once the PR is created, or when cleaning up after a failure. Do not rely on a shell `trap` — delete the temp file explicitly when the task completes.

```bash
BODY_FILE=$(mktemp)

# Capture the commit subject and changed files for substitution.
# COMMIT_SUBJECT is captured from the git tool's log action (action: "log", limit: 1).
# CHANGED_FILES is captured from the git tool's diff action (action: "diff", nameOnly: true,
# ref: "HEAD~1") when a parent exists, else (action: "diff", cached: true, nameOnly: true).
COMMIT_SUBJECT="<captured from git tool log>"
CHANGED_FILES="<captured from git tool diff>"

# Read the template and populate its real sections. The template does NOT
# contain literal placeholders like <commit subject> — it has real sections
# (Description, Type of Change, Testing, Coverage, Checklist). Fill the
# Description with the commit subject and changed files, and check the
# Type of Change box matching COMMIT_TYPE. Never emit a raw, unfilled template.
DESCRIPTION_TEXT="Commit: $COMMIT_SUBJECT. Changed files: $CHANGED_FILES."
case "$COMMIT_TYPE" in
  fix)   TYPE_BOX="- [x] Bugfix (non-breaking change which fixes an issue)" ;;
  feat)  TYPE_BOX="- [x] New feature (non-breaking change which adds functionality)" ;;
  docs)  TYPE_BOX="- [x] Documentation update" ;;
  chore) TYPE_BOX="- [x] CI / build / tooling" ;;
  *)     TYPE_BOX="- [x] New feature (non-breaking change which adds functionality)" ;;
esac

# Replace the Description placeholder line and check the matching Type of Change box.
# Use a temp file and sed with a delimiter that won't collide with the content.
sed -e "s|Describe the changes in 1-3 sentences. Use \"N/A\" if not applicable.|$DESCRIPTION_TEXT|" \
    -e "s|- \[ \] Bugfix (non-breaking change which fixes an issue)|$TYPE_BOX|" \
    -e "s|- \[ \] New feature (non-breaking change which adds functionality)|$TYPE_BOX|" \
    -e "s|- \[ \] Documentation update|$TYPE_BOX|" \
    -e "s|- \[ \] CI / build / tooling|$TYPE_BOX|" \
    "$TEMPLATE_FILE" > "$BODY_FILE"
```

**If no template file exists**, generate a minimal body and write it to a temp file:

```bash
BODY_FILE=$(mktemp)

# CHANGED_FILES is captured from the git tool's diff action (action: "diff", nameOnly: true,
# ref: "HEAD~1") when a parent exists, else (action: "diff", cached: true, nameOnly: true).
# COMMIT_SUBJECT is captured from the git tool's log action (action: "log", limit: 1).
CHANGED_FILES="<captured from git tool diff>"
COMMIT_SUBJECT="<captured from git tool log>"

cat > "$BODY_FILE" << BODYEOF
**Commit:** \`$COMMIT_SUBJECT\`

**Changed files:** \`$CHANGED_FILES\`
BODYEOF
```

**If `ISSUE_ID` is set**, append a `Closes` line to the body file so the source issue auto-closes when the PR merges:

```bash
if [ -n "$ISSUE_ID" ]; then
  echo "" >> "$BODY_FILE"
  echo "Closes #$ISSUE_ID" >> "$BODY_FILE"
fi
```

### 8.3 Create the PR

**Parameterize the PR target.** Do not hardcode the base branch, assignee, or label. Derive the base branch from the repo default, allow the assignee to be overridden, and map the commit type to the full label set:

```bash
# Base branch: derive from the repo default, not a hardcoded 'main'.
# Invoke the git tool with action: "remote", sub: "show", remote: "origin"; the
# result's `head` field is the default branch. Fall back to 'main' if unavailable.
BASE_BRANCH="${BASE_BRANCH:-$DEFAULT_BRANCH}"
if [ -z "$BASE_BRANCH" ]; then
  BASE_BRANCH="main"
fi

# Assignee: allow override; default to the repo owner.
PR_ASSIGNEE="${PR_ASSIGNEE:-$GH_OWNER}"

# Label: map the commit type to the full valid label set.
case "$COMMIT_TYPE" in
  fix)   PR_LABEL="bug" ;;
  feat)  PR_LABEL="feature" ;;
  docs)  PR_LABEL="docs" ;;
  chore) PR_LABEL="chore" ;;
  test)  PR_LABEL="test" ;;
  *)     PR_LABEL="feature" ;;
esac
```

**If `TEMPLATE_FILE` was found in Step 8.2:** Use the filled-in body from the temp file (Rule 5.4 compliance). Fill in every section from the template — do not leave any blank. If a section is not applicable, write `N/A`.

```bash
# Use the populated body file, not the raw template
# Include --repo for worktree compatibility
gh pr create \
  --title "<synthesized-title>" \
  --body-file "$BODY_FILE" \
  --base "$BASE_BRANCH" \
  --assignee "$PR_ASSIGNEE" \
  --label "$PR_LABEL" \
  --repo "$GH_REPO"
```

If `gh pr create` does not support `--body-file` in your version, use stdin:

```bash
gh pr create \
  --title "<synthesized-title>" \
  --body "@-" \
  --base "$BASE_BRANCH" \
  --assignee "$PR_ASSIGNEE" \
  --label "$PR_LABEL" \
  --repo "$GH_REPO" < "$BODY_FILE"
```

**If no template file exists:** Use the minimal body from the temp file:

```bash
gh pr create \
  --title "<synthesized-title>" \
  --body-file "$BODY_FILE" \
  --base "$BASE_BRANCH" \
  --assignee "$PR_ASSIGNEE" \
  --label "$PR_LABEL" \
  --repo "$GH_REPO"
```

**Label selection:** The `PR_LABEL` above maps the commit type (from Step 5.1) to the full valid label set (`bug`, `feature`, `docs`, `chore`, `test`). If multiple types are present, use the highest-priority one: `bug` > `feature` > `docs` > `chore` > `test`.

**After creating the PR, print the structured output:**

```
PR_NUMBER=<number>
PR_URL=<url>
```

Extract the number from the `gh pr create` output or from the PR URL. The URL format is `https://github.com/<owner>/<repo>/pull/<number>`.

## 9. Verification

### 9.1 Verify PR Body

After the PR is created (Step 8) or updated (Step 7), verify the PR body was set correctly by reading it back from the API. Use the `PR_NUMBER` from the structured output in Step 7 or 8:

```bash
ACTUAL_BODY=$(gh pr view "$PR_NUMBER" --json body --jq '.body' 2>/dev/null || true)
EXPECTED_BODY=$(cat "$BODY_FILE" 2>/dev/null || true)
if [ -n "$ACTUAL_BODY" ] && [ -n "$EXPECTED_BODY" ]; then
  if [ "$ACTUAL_BODY" = "$EXPECTED_BODY" ]; then
    echo "PR body verified successfully."
  else
    echo "WARNING: PR body mismatch detected."
    echo "Expected:"
    echo "$EXPECTED_BODY"
    echo ""
    echo "Actual:"
    echo "$ACTUAL_BODY"
    echo ""
    echo "Attempting to fix..."
    gh api "repos/$GH_REPO/pulls/$PR_NUMBER" -X PATCH -f body="$EXPECTED_BODY" 2>/dev/null || true
  fi
fi
```

### 9.2 Confirm PR URL

- Confirm the PR was created successfully (or note the existing PR URL from Step 7).
- Output the PR URL for the user so they can review it.

Example output:
```
PR created: https://github.com/<owner>/<repo>/pull/<number>
```

## Gotchas

- **Never commit directly to `main`.** Always create a feature branch first. The skill synthesizes a branch name automatically if none exists.
- **Empty change sets are silently rejected.** If `git status --porcelain` returns nothing after staging, the skill stops — no empty commits are created.
- **Existing PRs are detected and reused.** If a PR already exists for the branch, the skill skips PR creation and reports the existing PR number. Do not create duplicate PRs.
- **PR template sections must never be left blank.** If a section does not apply, write `N/A` rather than skipping it.

## Error Handling