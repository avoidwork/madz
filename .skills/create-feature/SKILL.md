---
name: create-feature
description: Orchestrates a complete feature lifecycle: receive goals, synthesize specs, propose via OpenSpec, commit specs to PR, apply tasks, commit implementation, archive, update PR, and post audit results. Creates an isolated git worktree for each run.
license: BSD 3-Clause
compatibility: Requires git with remote access, and gh CLI. OpenSpec is used only when the project root has an openspec/ directory; the openspec CLI is always installed and is never a signal. Requires git worktree support. When invoked as a sub-agent, requires a 30–60 minute timeout — the full pipeline (spec → PR → implement → archive → update PR) can take that long.
metadata:
  agent: coding
---

# Create Feature

> **⚠️ EXECUTION RULE:** Every code block in this skill is a shell command to **execute**. Do not print them as text, explain them, or treat them as examples — run them directly.

> **⚠️ WORKTREE SCOPING RULE (CRITICAL):** Each code block in this skill runs in a **fresh shell invocation**. A `cd` in one block does **NOT** persist to the next. Never assume you are still in the worktree. Every command that touches the worktree (git, openspec, npm) MUST be explicitly scoped to `$WORKTREE_PATH`:
> - **Worktree create & remove MUST go through the `git` tool's `worktree` action** (`action: "worktree"`, `sub: "add"` / `sub: "remove"`), never through a raw shell command via the `process` tool. The `git` tool is what sets and clears the worktree-scoped cwd; bypassing it via `process` leaves the cwd pointing at the main repo and every subsequent path resolves wrong.
> - For all other git commands, use `git -C "$WORKTREE_PATH" <command>` (this does NOT apply to `worktree add`/`remove`, which are handled by the `git` tool as above).
> - For openspec/npm/other tools: prefix with `cd "$WORKTREE_PATH" && <command>`.
> - Before any git/openspec/npm command, confirm the target: `git -C "$WORKTREE_PATH" rev-parse --show-toplevel` must print `$WORKTREE_PATH`. If it does not, abort — you are about to operate on the wrong repository.
> - **Never** run `git checkout`, `git add`, `git commit`, `git push`, `git reset`, or `git config` against the main repo (`$PROJECT_ROOT`) after the worktree is created. All feature work happens in the worktree only.

Orchestrate a complete feature lifecycle from raw goals to shipped code. This is the full pipeline — synthesis, specification, implementation, verification, delivery, and archive.

## Prerequisites

Before starting, ensure:
- You are in the project root directory (contains `package.json`)
- `gh` CLI is authenticated and configured
- The current branch is `main` (or will be checked out at step 0)

## OpenSpec Detection

Whether this run uses OpenSpec is decided by the `SKIP_OPENSPEC` flag if set, otherwise by **the project root having an `openspec/` directory.** The `openspec` CLI is always installed, so its presence says nothing about the project and must never be checked or used as a signal.

```bash
# SKIP_OPENSPEC is the authoritative override when set by the invoking skill.
# Otherwise, detect from the openspec/ directory.
if [ "${SKIP_OPENSPEC:-false}" = "true" ]; then
  USE_OPENSPEC=false
elif [ -d "$(git rev-parse --show-toplevel)/openspec" ]; then
  USE_OPENSPEC=true
else
  USE_OPENSPEC=false
fi
echo "USE_OPENSPEC=$USE_OPENSPEC"
```

- **`USE_OPENSPEC=true`:** run every step as written.
- **`USE_OPENSPEC=false`:** skip Step 4, Step 5, Step 6, the `openspec-apply-change` portion of Step 7, and the archive portion of Step 10. Implement the detailed goals from Step 1 directly, and run the other steps as written. Step 6.5 takes its source files from the Step 1 goals instead of `tasks.md`. Step 9 audits against the Step 1 goals only. Step 7.5 and the `commit-push` in Step 10 create the PR when none exists yet, since Step 6 did not. Because Step 6 is skipped, `${SESSION_ID}-pr-number.txt` is never written in this path — read `PR_NUMBER` from the conversation context (the commit-push output) instead of the file (see Step 12).

## Input Parsing

The input may include a `BRANCH_TYPE` prefix (e.g., `BRANCH_TYPE=fix create-feature ...`). Extract it if present in the conversation context.

Read `BRANCH_TYPE` from the conversation history if provided by the invoking skill. If not present, default to `feat`.

The input may also include a `NO_VERIFY` flag (e.g., `NO_VERIFY=true create-feature ...`). When set, create-feature passes `NO_VERIFY=true` to the `commit-push` skill so it commits with `--no-verify`, skipping the pre-commit hook (lint/coverage/full suite) and relying on CI/CD. When `NO_VERIFY` is not set, commit-push commits normally.

The input may also include a `SKIP_OPENSPEC` flag (e.g., `SKIP_OPENSPEC=true create-feature ...`). When set, create-feature forces `USE_OPENSPEC=false` regardless of whether an `openspec/` directory exists. This is the authoritative signal when the invoking skill (e.g., `fix-issue`) has determined the project has no OpenSpec workflow. When `SKIP_OPENSPEC` is not set, create-feature detects OpenSpec from the `openspec/` directory as described below. If `SKIP_OPENSPEC` conflicts with the directory detection, `SKIP_OPENSPEC` wins.

## Input

The user provides a list of goals/features in any format (natural language, JSON, markdown list, etc.). Parse and normalize them into a clean array of goal strings.

**Example input:**
> Add a new tool that can summarize web pages, and improve the TUI memory panel to show retention stats.

**Normalized goals:**
1. Add a new tool that can summarize web pages
2. Improve the TUI memory panel to show retention stats

---

## Step 0: Ensure Clean State

**Capture the project root and repository info (needed for worktree paths and gh commands):**

```bash
PROJECT_ROOT=$(git rev-parse --show-toplevel)
GIT_REMOTE=$(git remote get-url origin 2>/dev/null)
if echo "$GIT_REMOTE" | grep -q '^git@'; then
  GH_REPO=$(echo "$GIT_REMOTE" | sed 's/.*@[^:]*:\(.*\).git$/\1/')
elif echo "$GIT_REMOTE" | grep -q 'github\.com'; then
  GH_REPO=$(echo "$GIT_REMOTE" | sed 's/.*github\.com[/:]\(.*\).git$/\1/')
fi

if [ -z "$GH_REPO" ]; then
  echo "ERROR: Could not determine repository from git remote '$GIT_REMOTE'."
  exit 1
fi
echo "GH_REPO=$GH_REPO"
```

**Create a dedicated worktree directory as a sibling of the repo root.** Placing it *outside* the repo (e.g., `madz.worktrees/` next to `madz/`) avoids nesting a git repository inside the main working tree. A nested worktree is a known git footgun: it shows up as a nested repo to `git status`/`git clean`, and requires a `.gitignore` entry to hide it. A sibling directory keeps the repo pristine — no ignore entry needed, `git clean -fdx` is a no-op, and the worktree is still tracked normally via the `.git` file pointing back into the repo's `.git/worktrees/`.

```bash
WORKTREES_DIR="$(dirname "$PROJECT_ROOT")/$(basename "$PROJECT_ROOT").worktrees"
mkdir -p "$WORKTREES_DIR"
```

```bash
# Only checkout main if not already on it. Scope to the MAIN repo ($PROJECT_ROOT).
# This runs BEFORE the worktree exists, so it targets the main checkout.
if [ "$(git -C "$PROJECT_ROOT" branch --show-current)" != "main" ]; then
  # Verify main exists on remote before pulling
  REMOTE_MAIN=$(git ls-remote --heads origin main 2>/dev/null)
  if [ -n "$REMOTE_MAIN" ]; then
    git -C "$PROJECT_ROOT" fetch origin main
    git -C "$PROJECT_ROOT" checkout main
    git -C "$PROJECT_ROOT" pull origin main
  else
    echo "WARNING: No remote branch 'main' found. Current branch '$(git -C "$PROJECT_ROOT" branch --show-current)' will be used as-is."
  fi
fi
```

Verify the main working tree is clean:
```bash
git -C "$PROJECT_ROOT" status --porcelain
```

If there are uncommitted changes, report them and stop. Do not proceed with a dirty tree.

---

## Step 0.5: Capture Session ID

Capture a unique session identifier so that multiple instances (e.g., subagents) can run in parallel without file collisions.

```bash
# Portable: works in Alpine, minimal images, and standard Linux
# Generates 8 random hex chars from /dev/urandom, falls back to $RANDOM if unavailable
SESSION_ID=$(head -c 8 /dev/urandom 2>/dev/null | od -An -tx1 | tr -d ' \n' || echo $RANDOM$RANDOM$RANDOM)
echo "SESSION_ID=$SESSION_ID"
```

**Where to store temp files:** The agent running this skill decides where to place temp files. Use example names like `${SESSION_ID}-feature-goals.md`, `${SESSION_ID}-feature-prompt.md`, `${SESSION_ID}-audit-results.md`, and `${SESSION_ID}-pr-number.txt`. The agent may place them in `tmp/`, `state/`, or any other directory that fits the project's conventions.

**Cleanup:** The agent must remove all temp files and the worktree when the task completes, and also when cleaning up after a failure or interruption. Do not rely on a shell `trap` — explicitly clean up work files at the end of the task or during failure cleanup. The worktree path is defined in Step 0.75; the agent should track it and remove it as part of cleanup.

---

## Step 0.75: Create Isolated Worktree

Create a dedicated git worktree so all feature work is isolated from the main working tree. Using absolute paths (`PROJECT_ROOT`) prevents the worktree from being nested inside another worktree.

**Create the worktree through the `git` tool's `worktree` action** — `git` tool with `action: "worktree"`, `sub: "add"`, `path: "$WORKTREE_PATH"`, `branch: "main"`, `detach: true`. Do **NOT** run `git worktree add` through the `process` tool: the `git` tool is what sets the worktree-scoped cwd, and bypassing it via `process` leaves the cwd pointing at the main repo, so every subsequent path resolves wrong.

```bash
WORKTREE_PATH="${WORKTREES_DIR}/${SESSION_ID}"

# Record the original directory so we can return for cleanup
ORIGINAL_DIR=$(pwd)
echo "WORKTREE_PATH=$WORKTREE_PATH"
```

Verify the worktree was created and is the intended target before any further work. This is the single most important guard: every subsequent command must operate on the worktree, never on the main repo.

```bash
# VERIFY the worktree is the intended target before any further work.
# This is the single most important guard: every subsequent command must
# operate on the worktree, never on the main repo.
WORKTREE_TOPLEVEL=$(git -C "$WORKTREE_PATH" rev-parse --show-toplevel)
if [ "$WORKTREE_TOPLEVEL" != "$WORKTREE_PATH" ]; then
  echo "ERROR: Worktree top-level '$WORKTREE_TOPLEVEL' does not match '$WORKTREE_PATH'. Aborting."
  exit 1
fi
echo "WORKTREE_VERIFIED=$WORKTREE_PATH"
```

**All subsequent steps run against the worktree.** Do NOT rely on `cd` persisting — each code block is a fresh shell. Scope every command explicitly:

- Git: `git -C "$WORKTREE_PATH" <command>`
- openspec/npm/other: `cd "$WORKTREE_PATH" && <command>`

**Cleanup:** When the task completes, or when cleaning up after a failure or interruption, the agent must remove the worktree and all temp files. Do not rely on a shell `trap` — explicitly clean up work files at the end of the task or during failure cleanup. **Remove the worktree through the `git` tool's `worktree` action** (`action: "worktree"`, `sub: "remove"`, `path: "$WORKTREE_PATH"`, `force: true`) — never via `rm -rf` through the `process` tool, since the `git` tool is what clears the worktree-scoped cwd. Return to `$ORIGINAL_DIR`, and delete the temp files (`${SESSION_ID}-feature-goals.md`, `${SESSION_ID}-feature-prompt.md`, `${SESSION_ID}-audit-results.md`, `${SESSION_ID}-pr-number.txt`, `${SESSION_ID}-test-patterns.md`).

---

## Step 0.8: Install Dependencies

After the worktree is created, install the project dependencies before any tests run. Detect the project's language and package manager from the files present in the worktree, then run the appropriate install command. Do not assume npm — support any project and language loaded into madz.

```bash
cd "$WORKTREE_PATH"

# Detect the package manager / language from lockfiles and manifest files.
# Set PKG_MANAGER, TEST_CMD, and START_CMD so Steps 7 and 8 use the right
# commands for the detected ecosystem instead of hardcoding npm/node.
PKG_MANAGER=""
TEST_CMD=""
START_CMD=""

if [ -f "package-lock.json" ] || [ -f "package.json" ]; then
  PKG_MANAGER="npm"
  TEST_CMD="npm test"
  START_CMD="npm start"
  npm install
elif [ -f "pnpm-lock.yaml" ]; then
  PKG_MANAGER="pnpm"
  TEST_CMD="pnpm test"
  START_CMD="pnpm start"
  pnpm install
elif [ -f "yarn.lock" ]; then
  PKG_MANAGER="yarn"
  TEST_CMD="yarn test"
  START_CMD="yarn start"
  yarn install
elif [ -f "bun.lockb" ] || [ -f "bun.lock" ]; then
  PKG_MANAGER="bun"
  TEST_CMD="bun test"
  START_CMD="bun start"
  bun install
elif [ -f "pyproject.toml" ] || [ -f "requirements.txt" ] || [ -f "Pipfile" ]; then
  PKG_MANAGER="python"
  TEST_CMD="python -m pytest"
  START_CMD="python -m <module>"
  # Do NOT swallow install failures with `|| true`. If the install fails,
  # abort the pipeline so a broken dependency state is not committed.
  if ! python -m pip install -e . 2>/dev/null; then
    if ! pip install -r requirements.txt 2>/dev/null; then
      echo "ERROR: Python dependency install failed."
      exit 1
    fi
  fi
elif [ -f "Cargo.toml" ]; then
  PKG_MANAGER="cargo"
  TEST_CMD="cargo test"
  START_CMD="cargo run"
  cargo build
elif [ -f "go.mod" ]; then
  PKG_MANAGER="go"
  TEST_CMD="go test ./..."
  START_CMD="go run ."
  go mod download
elif [ -f "Gemfile" ]; then
  PKG_MANAGER="bundle"
  TEST_CMD="bundle exec rspec"
  START_CMD="bundle exec <command>"
  bundle install
elif [ -f "pom.xml" ] || [ -f "build.gradle" ] || [ -f "build.gradle.kts" ]; then
  PKG_MANAGER="gradle"
  TEST_CMD="./gradlew test"
  START_CMD="./gradlew run"
  echo "Java/Gradle project detected — run the project's build/install command."
else
  echo "WARNING: No recognized package manager detected. Install dependencies manually if required."
fi

echo "PKG_MANAGER=$PKG_MANAGER"
echo "TEST_CMD=$TEST_CMD"
echo "START_CMD=$START_CMD"
```

Verify the install succeeded before proceeding. If the project uses a package manager not listed above, use its equivalent install command and set `PKG_MANAGER`, `TEST_CMD`, and `START_CMD` accordingly. **Never swallow an install failure with `|| true`** — if any install command returns non-zero, abort the pipeline. A broken dependency state must not be committed.

---

## Step 1: Synthesize Detailed Goals

Take the raw goals from the input and expand each into a more detailed, actionable specification. For each goal, produce:

- **Goal:** The original goal string
- **Scope:** What is included and explicitly excluded
- **Key Requirements:** 3-5 concrete requirements
- **Acceptance Criteria:** How success is measured
- **Dependencies:** Any existing code, configs, or specs that need to change
- **Risks / Edge Cases:** Potential pitfalls to consider

Write the detailed goals to a file named `${SESSION_ID}-feature-goals.md` (use an example name — the agent decides where to place it). This file serves as the source of truth for all subsequent audits.

---

## Step 2: Synthesize Proposal Prompt

Using the detailed goals from Step 1, synthesize a multi-paragraph proposal prompt suitable for feeding into `openspec-propose`. The prompt should:

- Start with a parseable change name on the first line: `CHANGE_NAME: <kebab-case-name>` (e.g., `CHANGE_NAME: web-page-summarizer-tui-memory-stats`)
- Include a concise summary of what is being built and why
- Describe the technical approach in 2-4 paragraphs
- Reference specific files, modules, and patterns in the codebase
- Note any architectural decisions or trade-offs
- Be specific enough that `openspec new change` + artifact generation will produce useful specs

Write the proposal prompt to a file named `${SESSION_ID}-feature-prompt.md` (use an example name — the agent decides where to place it).

---

## Step 3: Extract Change Name

Parse the change name from the proposal prompt in Step 2. This is the kebab-case identifier that will be used for the OpenSpec change directory.

```bash
CHANGE_NAME=$(grep -o 'CHANGE_NAME: .*' "${WORKTREE_PATH}/${SESSION_ID}-feature-prompt.md" | sed 's/^CHANGE_NAME: //' | sed 's/ *$//' | head -1)
if [ -z "$CHANGE_NAME" ]; then
  CHANGE_NAME=$(basename "$WORKTREE_PATH" | tr '[:upper:]' '[:lower:]' | tr ' ' '-')
fi
echo "CHANGE_NAME=$CHANGE_NAME"
```

---

## Step 3.5: Create Feature Branch

Determine the branch type from the input context. If the input contains a reference to an issue with a known type (e.g., from `fix-issue` chain), extract it. Otherwise, default to `feat`.

Valid types: `feat`, `fix`, `chore`, `docs`, `test`.

Strip any existing type prefix from `$CHANGE_NAME` to avoid double-prefixing:

```bash
# Determine branch type — default to feat if not specified
BRANCH_TYPE="${BRANCH_TYPE:-feat}"

# Validate branch type
case "$BRANCH_TYPE" in
  feat|fix|chore|docs|test) ;;
  *) BRANCH_TYPE="feat" ;;
esac

# Strip any existing type prefix from CHANGE_NAME to avoid double-prefixing
BRANCH_NAME=$(echo "$CHANGE_NAME" | sed 's/^\(feat\|fix\|chore\|docs\|test\)\///')
git -C "$WORKTREE_PATH" checkout -b "${BRANCH_TYPE}/${BRANCH_NAME}"
```

Verify the branch was created **in the worktree**:
```bash
git -C "$WORKTREE_PATH" branch --show-current
```

---

## Step 4: Create OpenSpec Change

Run the OpenSpec propose workflow for the synthesized change:

```bash
cd "$WORKTREE_PATH" && openspec new change "$CHANGE_NAME"
```

Then generate all artifacts using this procedure (optimized for the automated pipeline). All openspec commands run in the worktree:

1. Get the artifact build order:
   ```bash
   cd "$WORKTREE_PATH" && openspec status --change "$CHANGE_NAME" --json
   ```

2. For each artifact that is `ready` (dependencies satisfied):
   - Get instructions: `cd "$WORKTREE_PATH" && openspec instructions <artifact-id> --change "$CHANGE_NAME" --json`
   - Read any completed dependency files for context
   - Create the artifact file using the template and following the instructions
   - Re-run `cd "$WORKTREE_PATH" && openspec status --change "$CHANGE_NAME" --json` after each artifact

3. Continue until all `applyRequires` artifacts are complete.

After completion, verify all expected files exist:
```bash
ls -la "$WORKTREE_PATH/openspec/changes/$CHANGE_NAME/"
```

Expected files: `.openspec.yaml`, `proposal.md`, `design.md`, `tasks.md`, and any spec deltas in `specs/`.

If any expected file is missing, stop and report the error.

---

## Step 5: Audit Specs Against Goals (Up to 3 Iterations)

Read the detailed goals from the file named `${SESSION_ID}-feature-goals.md` (use an example name — the agent decides where to place it) and the generated spec documents (proposal.md, design.md, tasks.md, and any spec deltas).

Perform a thorough audit:

1. **Coverage audit:** Does every detailed goal have corresponding requirements in the specs?
2. **Fidelity audit:** Do the specs faithfully represent the original intent of each goal?
3. **Completeness audit:** Are there missing requirements, edge cases, or acceptance criteria not captured?
4. **Consistency audit:** Do the tasks in tasks.md map to the requirements in the specs?

Write audit findings to a file named `${SESSION_ID}-audit-results.md` (use an example name — the agent decides where to place it).

**Structured decision:** If the harness provides a structured-decision tool (e.g., `decision`), use it to decide whether errors remain before iterating. Pass the audit findings as state.

```
Question: "Do the specs faithfully cover all goals with no errors?"
Type: noul
Criteria:
  false = missing requirements, fidelity gaps, or task-spec mismatch
  true  = all goals covered, faithful, complete, consistent
Example answer: false
```

**Important:** The `noul` type returns a *single float in [0,1]*, not a label — it is the probability of `true`. Interpret it as: `≥ 0.6` → true (no errors, proceed), `≤ 0.4` → false (errors remain, iterate), between → unknown. Fall back to manual review if no decision tool is available.

**If errors are found:**
- Fix the spec documents to address each finding
- Update tasks.md if task-to-spec mapping is broken
- Re-audit (increment iteration count)
- Repeat until no errors remain or 3 iterations are exhausted

**If no errors are found:**
- Proceed to Step 6

---

## Step 6: Commit & Push OpenSpec Files (worktree-aware)

**Purpose:** Lock the spec documents into a pull request before implementation begins.

**Do not chain `commit-push`.** `commit-push` is not worktree-aware — it runs bare, unscoped git commands (`git branch --show-current`, `git checkout -b`, `git add`, `git commit`, `git push`) that resolve against the wrong repository when invoked from a worktree context, producing an orphan branch with an "initial" root commit at HEAD and a bare state in `.git/config`. All git operations in this skill are scoped to `$WORKTREE_PATH` with `git -C "$WORKTREE_PATH"`.

The feature branch was already created in Step 3.5 (`${BRANCH_TYPE}/${BRANCH_NAME}`). Stage, commit, and push the OpenSpec files from within the worktree:

```bash
# Confirm the target before any git command (the single most important guard).
git -C "$WORKTREE_PATH" rev-parse --show-toplevel

# Stage and commit the OpenSpec files in the worktree.
git -C "$WORKTREE_PATH" add openspec/changes/"$CHANGE_NAME"
git -C "$WORKTREE_PATH" commit -m "feat: add $CHANGE_NAME proposal"

# Push the feature branch to the remote.
git -C "$WORKTREE_PATH" push -u origin "${BRANCH_TYPE}/${BRANCH_NAME}"
```

Create the PR (or reuse an existing one) with `gh`, scoped to the repo and the feature branch:

```bash
# Determine the repo dynamically.
GIT_REMOTE=$(git -C "$WORKTREE_PATH" remote get-url origin 2>/dev/null)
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
  PR_URL=$(gh pr create --title "feat: add $CHANGE_NAME proposal" --body-file "$BODY_FILE" --base main --head "${BRANCH_TYPE}/${BRANCH_NAME}" --repo "$GH_REPO")
  PR_NUMBER=$(echo "$PR_URL" | sed 's/.*\/pull\///')
fi
echo "PR_NUMBER=$PR_NUMBER"
echo "PR_URL=$PR_URL"
```

Write it to a file for later use in Step 12:

```bash
echo "$PR_NUMBER" > "${SESSION_ID}-pr-number.txt"
```

If the commit or push fails, report the error and stop. Do not attempt to recover with manual git commands.

**After reading the PR number, continue to Step 7.** Do not stop or wait for further input — the pipeline proceeds automatically.
---

## Step 6.5: Discover Related Tests

Before implementing, read existing tests to understand the project's testing conventions, patterns, and structure. This ensures new tests (if any are required by the tasks) follow the established style.

**Identify source files from the spec:** Look at the tasks in `tasks.md`, the design document, and spec deltas to determine which source files will be created or modified.

**Find related tests using these rules.** The `src/` and `tests/unit/` paths below are examples for a Node.js project; derive the actual source and test directories from the detected ecosystem (`PKG_MANAGER` from Step 0.8) and the project's layout, not from a hardcoded convention.

1. **Nested test directory** (most common): If the source file lives in `src/foo/bar.js`, look for `tests/unit/foo/bar.test.js` or `tests/unit/bar.test.test.js`. Mirror the directory structure.
2. **Flat test directory**: If tests live in a flat `tests/` or `tests/unit/` directory with no nesting, find tests by filename matching — e.g., `src/foo/bar.js` → `tests/bar.test.js` or `tests/bar.test.test.js`.
3. **Sibling test file**: Some projects place test files alongside source — e.g., `src/foo/bar.js` with `src/foo/bar.test.js` or `src/foo/bar.spec.js`.
4. **Module-level test**: If no exact match exists, look for a test file that covers the parent module or directory — e.g., `tests/unit/foo.test.js` covering everything in `src/foo/`.

**For each source file being created or modified:**

```bash
# Example: find related tests for src/scheduler/runner.js
# 1. Check nested test directory
ls tests/unit/scheduler/runner.test.js 2>/dev/null && echo "found: tests/unit/scheduler/runner.test.js"

# 2. Check flat test directory by name
ls tests/runner.test.js 2>/dev/null && echo "found: tests/runner.test.js"

# 3. Check sibling test file
ls src/scheduler/runner.test.js 2>/dev/null && echo "found: src/scheduler/runner.test.js"

# 4. Check parent module test
ls tests/unit/scheduler.test.js 2>/dev/null && echo "found: tests/unit/scheduler.test.js"
```

Read every test file you discover. Pay attention to:
- **Assertion style** — `assert`, `chai`, `node --test`, custom helpers
- **Mocking patterns** — how dependencies, external services, and config are mocked
- **Test structure** — `describe`/`it` nesting, fixture setup, teardown
- **Naming conventions** — test file and test case naming
- **Common helpers** — shared test utilities, factories, or fixtures

Write a brief summary of the patterns you found to `${SESSION_ID}-test-patterns.md` (use an example name — the agent decides where to place it). This becomes context for Step 7 when implementing tests.

If no related tests exist, note "No existing tests found — follow project conventions from AGENTS.md §3.5" and proceed.

---

## Step 7: Apply Tasks (via openspec-apply-change)

Invoke the `openspec-apply-change` skill to implement all tasks from `tasks.md`.

The `openspec-apply-change` skill will:
- Read the tasks from `tasks.md`
- Implement each task sequentially
- Mark tasks complete as `[x]` in `tasks.md`
- Report progress as "N/M tasks complete"

**Wait for the skill to complete.** Do not proceed to Step 7.5 until all tasks are marked complete.

If the skill reports that tasks are blocked (missing artifacts), report the error and stop. Do not proceed with incomplete work.

**If interrupted (timeout, context limit):** Re-invoke `openspec-apply-change "$CHANGE_NAME"` to resume from where it left off. The skill checks task status and only implements remaining tasks.

After completion, verify:
- All tasks in `tasks.md` are marked `[x]`

**After verification, continue to Step 7.5.** Do not stop or wait for further input — the pipeline proceeds automatically.

**Check which npm scripts are available before running them** — not all projects define the same scripts:

```bash
AVAILABLE_SCRIPTS=$(cd "$WORKTREE_PATH" && node -e "console.log(Object.keys(require('./package.json').scripts || {}).join('\n'))" 2>/dev/null)
```

**Run only the tests that cover the feature or fix being worked on** — not the full suite. The full suite runs in CI/CD. Use the test files discovered in Step 6.5 and run only those. Use the `TEST_CMD` detected in Step 0.8 for the project's ecosystem — do not hardcode `node --test`:

```bash
# Run only the tests covering the changed files (identified in Step 6.5).
# Use the detected TEST_CMD; scope to the relevant files when the runner accepts them.
cd "$WORKTREE_PATH" && $TEST_CMD tests/unit/<module>/<file>.test.js ...
```

- If the project's `test` script accepts file arguments, scope it to the relevant files instead of running the whole suite.
- If `lint` script exists, run: `cd "$WORKTREE_PATH" && $PKG_MANAGER run lint`
- If `coverage` script exists, run: `cd "$WORKTREE_PATH" && $PKG_MANAGER run coverage`
- If no script exists in package.json, skip the step and note "No script defined — skipped."

If any verification fails, fix the issues and re-verify.

---

## Step 7.5: Commit & Push Implementation Code (worktree-aware)

**Purpose:** Push the code produced by `openspec-apply-change` to the open PR.

**Do not chain `commit-push`.** `commit-push` is not worktree-aware and corrupts the main repo when invoked from a worktree context. All git operations here are scoped to `$WORKTREE_PATH`.

Stage, commit, and push the implementation files from within the worktree:

```bash
# Confirm the target before any git command.
git -C "$WORKTREE_PATH" rev-parse --show-toplevel

# Stage the implementation files (not openspec files — they are already committed).
git -C "$WORKTREE_PATH" add -u
git -C "$WORKTREE_PATH" add <implementation-file-paths>

# Commit using the conventional commit format from the scanned project rules §5.1.
# Use --no-verify when the NO_VERIFY flag is set, or when the change is docs-only.
if [ "$NO_VERIFY" = "true" ] || [ "$COMMIT_TYPE" = "docs" ]; then
  git -C "$WORKTREE_PATH" commit --no-verify -m "${COMMIT_TYPE}: ${COMMIT_SUBJECT}"
else
  git -C "$WORKTREE_PATH" commit -m "${COMMIT_TYPE}: ${COMMIT_SUBJECT}"
fi

# Push the feature branch to the remote.
git -C "$WORKTREE_PATH" push origin "${BRANCH_TYPE}/${BRANCH_NAME}"
```

The PR was created in Step 6 (or already exists). The `PR_NUMBER` is read from the conversation context — it is not produced by a chained skill here.

**After the commit and push complete, continue to Step 8.** Do not stop or wait for further input — the pipeline proceeds automatically.

---

## Step 8: Verify Application Starts

After tasks are applied, verify the application actually starts without crashing. Use the `START_CMD` detected in Step 0.8 for the project's ecosystem — do not hardcode `npm start`.

**Run with a timeout** — use a portable approach that works on both GNU and BSD:

```bash
# Portable timeout: use Perl if available, otherwise background + sleep + kill
# Runs in the worktree. Uses the detected START_CMD.
if command -v timeout >/dev/null 2>&1; then
  cd "$WORKTREE_PATH" && timeout 10 $START_CMD 2>&1 || true
else
  cd "$WORKTREE_PATH" && $START_CMD &
  APP_PID=$!
  sleep 10
  kill $APP_PID 2>/dev/null || true
  wait $APP_PID 2>/dev/null || true
fi
```

If the application fails to start, fix the issue before proceeding. Do not skip this step — a crashing application means the implementation is flawed.

---

## Step 9: Audit Results Against Specs & Goals (Up to 3 Iterations)

Read the original goals from the file named `${SESSION_ID}-feature-goals.md` (use an example name — the agent decides where to place it) and the spec documents. Audit the implemented results:

1. **Goal fulfillment:** Does the implementation satisfy every detailed goal?
2. **Spec compliance:** Does the code match the requirements in the spec documents?
3. **Task completion:** Were all tasks in tasks.md actually implemented correctly?
4. **Quality check:** Are there any obvious issues, missing edge cases, or inconsistencies?

Write audit findings to the file named `${SESSION_ID}-audit-results.md` (use an example name — the agent decides where to place it) (overwrite previous results).

**The audit-results file MUST end with a `## Verdict` section.** This is a machine-readable signal consumed by downstream skills (e.g., `scan-issues` reads it to decide whether to enable auto-merge). The verdict must state clearly whether the audit passed or failed, e.g.:

```
## Verdict

No errors found. All goals fulfilled, spec-compliant, tasks complete.
```

or, when errors remain:

```
## Verdict

Errors found. <summary of remaining issues>.
```

**Structured decision:** If the harness provides a structured-decision tool (e.g., `decision`), use it to decide whether errors remain before iterating. Pass the audit findings as state.

```
Question: "Does the implementation satisfy every goal with no errors?"
Type: noul
Criteria:
  false = missing goals, spec violations, incomplete tasks, or quality issues
  true  = all goals fulfilled, spec-compliant, tasks complete, no obvious issues
Example answer: false
```

**Important:** The `noul` type returns a *single float in [0,1]*, not a label — it is the probability of `true`. Interpret it as: `≥ 0.6` → true (no errors, proceed), `≤ 0.4` → false (errors remain, iterate), between → unknown. Fall back to manual review if no decision tool is available.

**If errors are found:**
- Fix the code to address each finding
- Re-verify tests and lint pass
- Re-audit (increment iteration count)
- Repeat until no errors remain or 3 iterations are exhausted

**If no errors are found:**
- Proceed to Step 10

---

## Step 10: Archive and Push (openspec-archive-change → worktree-aware push)

**Purpose:** Archive the OpenSpec change and push the archive (and any remaining implementation fixes from Step 9) to the open PR.

1. **Archive the OpenSpec change with automatic sync:**

    1. **Archive with retry on validation failure** (up to 3 attempts):

        ```bash
        ARCHIVE_ATTEMPTS=0
        ARCHIVE_MAX=3
        while [ $ARCHIVE_ATTEMPTS -lt $ARCHIVE_MAX ]; do
          ARCHIVE_ATTEMPTS=$((ARCHIVE_ATTEMPTS + 1))
          echo "Archive attempt $ARCHIVE_ATTEMPTS/$ARCHIVE_MAX..."

          ARCHIVE_OUTPUT=$(cd "$WORKTREE_PATH" && openspec archive "$CHANGE_NAME" --yes 2>&1)
          ARCHIVE_EXIT=$?

          if [ $ARCHIVE_EXIT -eq 0 ]; then
            echo "$ARCHIVE_OUTPUT" > "${SESSION_ID}-archive-output.md"
            echo "Archive succeeded on attempt $ARCHIVE_ATTEMPTS."
            break
          fi

          echo "Archive failed (attempt $ARCHIVE_ATTEMPTS): $ARCHIVE_OUTPUT"
          echo "$ARCHIVE_OUTPUT" > "${SESSION_ID}-archive-error.md"

          if [ $ARCHIVE_ATTEMPTS -ge $ARCHIVE_MAX ]; then
            echo "ERROR: Archive failed after $ARCHIVE_MAX attempts. Stopping."
            exit 1
          fi
        done
        ```

    2. **When presented with a sync prompt**, automatically choose **sync** (the recommended option). Do not require user input — just select sync:
        - If the prompt shows "Sync now (recommended)" / "Archive without syncing" → choose "Sync now (recommended)"
        - If the prompt shows "Archive now" / "Sync anyway" / "Cancel" → choose "Archive now"
        - If no delta specs exist → proceed without sync prompt

    3. **Resolve spec issues if archive validation failed** (up to 3 fix iterations):

        If the archive step above exited with an error (i.e., `openspec archive` returned non-zero and the loop terminated via `exit 1`), the file `${SESSION_ID}-archive-error.md` contains the error details. Use those details to identify and fix the underlying spec issues:

        - Read `${SESSION_ID}-archive-error.md` to understand what validation failed (missing requirements, inconsistent specs, task-to-spec mismatches, etc.)
        - Fix the relevant spec documents (proposal.md, design.md, tasks.md, and any spec deltas in `specs/`)
        - Update tasks.md if task-to-spec mapping is broken
        - Re-run the archive attempt (go back to step 1 above)
        - Repeat until archive succeeds or 3 fix iterations are exhausted

        **If archive still fails after 3 fix iterations**, report the remaining validation errors and stop. Do not proceed with an unarchived change.

    4. **Verify** the archive was created:
        ```bash
        ls "$WORKTREE_PATH/openspec/changes/archive/"
        ```

    The change directory should now be under `openspec/changes/archive/YYYY-MM-DD-<name>/`.

2. **Push the archive (and all remaining changes) to the open PR** with worktree-aware git commands. Do **not** chain `commit-push` — it is not worktree-aware and corrupts the main repo.

    ```bash
    # Confirm the target before any git command.
    git -C "$WORKTREE_PATH" rev-parse --show-toplevel

    # Stage the archived change directory, any delta specs synced from the
    # archive, and any remaining implementation fixes from Step 9.
    git -C "$WORKTREE_PATH" add -u
    git -C "$WORKTREE_PATH" add openspec/changes/archive/

    # Commit using the conventional commit format from the scanned project rules §5.1.
    # Use --no-verify when the NO_VERIFY flag is set, or when the change is docs-only.
    if [ "$NO_VERIFY" = "true" ] || [ "$COMMIT_TYPE" = "docs" ]; then
      git -C "$WORKTREE_PATH" commit --no-verify -m "${COMMIT_TYPE}: ${COMMIT_SUBJECT}"
    else
      git -C "$WORKTREE_PATH" commit -m "${COMMIT_TYPE}: ${COMMIT_SUBJECT}"
    fi

    # Push the feature branch to the remote.
    git -C "$WORKTREE_PATH" push origin "${BRANCH_TYPE}/${BRANCH_NAME}"
    ```

    The `PR_NUMBER` is read from the conversation context — it is not produced by a chained skill here.

**After the archive and push complete, continue to Step 11.** Do not stop or wait for further input — the pipeline proceeds automatically.

---

## Step 11: Update PR Title & Description (via update-pr)

**Purpose:** Set the final, accurate PR title and description reflecting what was actually implemented.

Invoke the `update-pr` skill to update the PR. This skill scans project rules for conventions and the PR template, synthesizes both from the delta between the branch and target, and applies changes via `gh api`.

The `update-pr` skill will:
- Gather the actual changes made (`git diff main...HEAD --stat`, `git diff main...HEAD --name-only`)
- Synthesize a final PR description that reflects what was actually implemented, references specific files and modules changed, notes any deviations from the original plan, and includes a testing coverage summary
- Follow the PR template format from the scanned project rules §5.4
- Update the PR using `gh api`

After `update-pr` completes, verify the PR was updated correctly by checking the PR on GitHub.

Add a reusable capture pattern to confirm `PR_NUMBER` is still available from the conversation history after `update-pr` completes:

```bash
# PR_NUMBER was already captured from earlier commit-push steps.
# Re-read it from the conversation context to confirm it's still available.
# Substitute the actual number read from the conversation here.
PR_NUMBER="<PR_NUMBER_VALUE>"
if [ -z "$PR_NUMBER" ]; then
  echo "ERROR: PR_NUMBER not found in conversation context after update-pr."
  exit 1
fi
echo "PR_NUMBER=$PR_NUMBER (verified after update-pr)"
```

**After verification, continue to Step 12.** Do not stop or wait for further input — the pipeline proceeds automatically.

---

## Step 12: Post Audit Results as PR Comment

Post the final audit results from Step 9 as a comment on the PR:

```bash
# PR_NUMBER is read from the conversation context (the commit-push output),
# not from a file. In the non-OpenSpec path Step 6 is skipped, so
# ${SESSION_ID}-pr-number.txt is never written — do not rely on it.
# Substitute the actual number read from the conversation here.
PR_NUMBER="<PR_NUMBER_VALUE>"
if [ -z "$PR_NUMBER" ]; then
  echo "ERROR: Could not capture PR_NUMBER from commit-push output."
  exit 1
fi
gh pr comment "$PR_NUMBER" --body "$(cat "${WORKTREE_PATH}/${SESSION_ID}-audit-results.md")" --repo "$GH_REPO"
```

---

## Step 12.5: Return the PR Link (no polling)

After the audit comment is posted, **return the PR link and stop.** Do **NOT** poll the PR for CI status or wait for it to go green. CI/CD and auto-merge are handled by the caller (e.g., `scan-issues` enables auto-merge on an audit pass and lets GitHub merge when checks are green). The subagent must not block on a poll-until-green loop.

**Division of responsibility:** the `create-feature` subagent never polls — it returns the PR link and stops. The `scan-issues` orchestrator is the one that enables auto-merge and, when it recovers an incomplete run in-line (scan-issues §5.4), polls the PR and addresses CI/review feedback. Do not poll here; that is the caller's job.

Print the PR link as the final structured output. If this run was invoked for a specific issue (e.g., via `fix-issue`), also print `ISSUE_ID=<number>` so the downstream `commit-push` skill can add a `Closes #<ISSUE_ID>` line to the PR body:

```
ISSUE_ID=<number>
PR_NUMBER=<number>
PR_URL=<url>
```

---

## Step 13: Final Report

Print a summary:

```
Feature lifecycle complete.
Change: $CHANGE_NAME
PR: <URL>
Goals addressed: <count>/<total>
Iterations: <spec-audit-x>, <impl-audit-y>
Tests: passing
Lint: passing
Coverage: maintained
```

**The PR link (`PR_URL`) is the primary return value.** The caller consumes it to hand off to auto-merge or review; the subagent does not wait on the PR's CI status.

---

## Step 14: Cleanup

Cleanup is the agent's responsibility. When the task completes, or when cleaning up after a failure or interruption, remove the worktree and all temp files as described in Step 0.75. Do not rely on a shell `trap` — explicitly clean up work files at the end of the task or during failure cleanup. Remove the worktree through the `git` tool's `worktree` action (`sub: "remove"`, `force: true`), never via `rm -rf` through the `process` tool.

Verify the worktree was removed:
```bash
ls "$WORKTREE_PATH" 2>&1 || echo "Worktree cleaned up successfully."
```

---

## Error Handling

- If any step fails, report the error clearly and stop. Do not continue with incomplete work.
- If 3 audit iterations are exhausted and errors remain, report the remaining issues and stop.
- If `gh` API calls fail, report the error and provide the manual commands needed.
- Always leave the repository in a clean state (working tree clean, on the feature branch).

## Gotchas

- **Session IDs prevent collisions.** When running multiple instances (e.g., subagents), always use a unique `SESSION_ID` to avoid temp file collisions.
- **Never chain `commit-push` from a worktree.** `commit-push` is not worktree-aware — it runs bare, unscoped git commands that resolve against the wrong repository when invoked from a worktree context, producing an orphan branch with an "initial" root commit at HEAD and a bare state in `.git/config`. Steps 6, 7.5, and 10 perform git operations inline, scoped to `$WORKTREE_PATH` with `git -C "$WORKTREE_PATH"`. `commit-push` is only safe when run against the main repo.
- **The pipeline is non-blocking.** After each step completes, the pipeline proceeds automatically. Do not wait for user confirmation between steps.
- **`openspec-apply-change` is resumable.** If interrupted by timeout or context limit, re-invoke with the same `CHANGE_NAME` to resume from where it left off.
left off.
