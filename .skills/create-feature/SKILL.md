---
name: create-feature
description: "Orchestrates a complete feature lifecycle: receive goals, synthesize specs, propose via OpenSpec, commit specs to PR, apply tasks, commit implementation, archive, update PR, and post audit results. Creates an isolated git worktree for each run."
license: BSD 3-Clause
compatibility: Requires git with remote access, and gh CLI. OpenSpec is used only when the project root has an openspec/ directory; the openspec CLI is always installed and is never a signal. Requires git worktree support. When invoked as a sub-agent, requires a 30–60 minute timeout — the full pipeline (spec → PR → implement → archive → update PR) can take that long.
metadata:
  agent: coding
---

# Create Feature

> **⚠️ EXECUTION RULE:** Every code block in this skill is a shell command to **execute**. Do not print them as text, explain them, or treat them as examples — run them directly.

> **⚠️ NETWORK EGRESS RULE:** Shell commands that call `gh` (or any network service) must be executed with network egress enabled. The `restrictedProcess` tool denies network by default, so `gh` calls fail with a connection error unless `network: true` is passed.

> **⚠️ WORKTREE SCOPING RULE (CRITICAL):** Read `references/worktree-scoping.md` before any git/openspec/npm command in this skill. It defines how every command must be scoped to `$WORKTREE_PATH` and why raw shell `git -C` is forbidden.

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
elif [ -d "$PROJECT_ROOT/openspec" ]; then
  USE_OPENSPEC=true
else
  USE_OPENSPEC=false
fi
echo "USE_OPENSPEC=$USE_OPENSPEC"
```

- **`USE_OPENSPEC=true`:** run every step as written.
- **`USE_OPENSPEC=false`:** skip Step 4, Step 5, Step 6, the `openspec-apply-change` portion of Step 7, and the archive portion of Step 10. Implement the detailed goals from Step 1 directly, and run the other steps as written. Step 6.5 takes its source files from the Step 1 goals instead of `tasks.md`. Step 9 audits against the Step 1 goals only. Step 7.5 and the `commit-push` in Step 10 create the PR when none exists yet, since Step 6 did not. Because Step 6 is skipped, `/tmp/${SESSION_ID}-pr-number.txt` is never written in this path — read `PR_NUMBER` from the conversation context (the commit-push output) instead of the file (see Step 12).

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

Invoke the `git` tool with `action: "rev-parse"`, `flag: "--show-toplevel"` to capture `PROJECT_ROOT`, and `action: "remote"`, `sub: "get-url"`, `remote: "origin"` to capture `GIT_REMOTE` (the result's `url` field). Then parse the repo:

```bash
# PROJECT_ROOT and GIT_REMOTE are captured from the git tool results.
if echo "$GIT_REMOTE" | grep -q '^git@'; then
  GH_REPO=$(echo "$GIT_REMOTE" | sed 's/.*@[^:]*:\(.*\)\.git$/\1/')
elif echo "$GIT_REMOTE" | grep -q 'github\.com'; then
  GH_REPO=$(echo "$GIT_REMOTE" | sed 's/.*github\.com[/:]\(.*\)\.git$/\1/')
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

**Ensure we are on main** — Invoke the `git` tool with `action: "branch"`, `sub: "list"`, `current: true`. If the result is not `main`, invoke the `git` tool with `action: "checkout"`, `branch: "main"`, then `action: "pull"`, `remote: "origin"`.

**Verify the working tree is clean** — Invoke the `git` tool with `action: "status"`. If there are uncommitted changes, report them and stop. Do not proceed with a dirty tree.

---

## Step 0.5: Capture Session ID

Capture a unique session identifier so that multiple instances (e.g., subagents) can run in parallel without file collisions.

```bash
# Portable: works in Alpine, minimal images, and standard Linux
# Generates 8 random hex chars from /dev/urandom, falls back to $RANDOM if unavailable
SESSION_ID=$(head -c 8 /dev/urandom 2>/dev/null | od -An -tx1 | tr -d ' \n' || echo $RANDOM$RANDOM$RANDOM)
echo "SESSION_ID=$SESSION_ID"
```

**Where to store temp files:** Save all temp files to `/tmp` for consistency. Use example names like `/tmp/${SESSION_ID}-feature-goals.md`, `/tmp/${SESSION_ID}-feature-prompt.md`, `/tmp/${SESSION_ID}-audit-results.md`, and `/tmp/${SESSION_ID}-pr-number.txt`.

**Cleanup:** The agent must remove all temp files and the worktree when the task completes, and also when cleaning up after a failure or interruption. Do not rely on a shell `trap` — explicitly clean up work files at the end of the task or during failure cleanup. The worktree is created in Step 3.5; the agent should track it and remove it as part of cleanup.

---

## Step 1: Synthesize Detailed Goals

Take the raw goals from the input and expand each into a more detailed, actionable specification. For each goal, produce:

- **Goal:** The original goal string
- **Scope:** What is included and explicitly excluded
- **Key Requirements:** 3-5 concrete requirements
- **Acceptance Criteria:** How success is measured
- **Dependencies:** Any existing code, configs, or specs that need to change
- **Risks / Edge Cases:** Potential pitfalls to consider

Write the detailed goals to a file named `/tmp/${SESSION_ID}-feature-goals.md`. This file serves as the source of truth for all subsequent audits.

---

## Step 2: Synthesize Proposal Prompt

Using the detailed goals from Step 1, synthesize a multi-paragraph proposal prompt suitable for feeding into `openspec-propose`. The prompt should:

- Start with a parseable change name on the first line: `CHANGE_NAME: <kebab-case-name>` (e.g., `CHANGE_NAME: web-page-summarizer-tui-memory-stats`)
- Include a concise summary of what is being built and why
- Describe the technical approach in 2-4 paragraphs
- Reference specific files, modules, and patterns in the codebase
- Note any architectural decisions or trade-offs
- Be specific enough that `openspec new change` + artifact generation will produce useful specs

Write the proposal prompt to a file named `/tmp/${SESSION_ID}-feature-prompt.md`.

---

## Step 3: Extract Change Name

Parse the change name from the proposal prompt in Step 2. This is the kebab-case identifier that will be used for the OpenSpec change directory.

```bash
CHANGE_NAME=$(grep -o 'CHANGE_NAME: .*' "/tmp/${SESSION_ID}-feature-prompt.md" | sed 's/^CHANGE_NAME: //' | sed 's/ *$//' | head -1)
if [ -z "$CHANGE_NAME" ]; then
  CHANGE_NAME=$(basename "$WORKTREE_PATH" | tr '[:upper:]' '[:lower:]' | tr ' ' '-')
fi
echo "CHANGE_NAME=$CHANGE_NAME"
```

---

## Step 3.5: Create Worktree with Feature Branch

This is the **only** step that creates the worktree. It creates the worktree and the feature branch in a single `worktree add` call using the simplified signature (`path`, `branch`, `ref`). Do **NOT** create the worktree anywhere else in this skill.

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

# Derive the worktree path from the session id.
WORKTREE_PATH="${WORKTREES_DIR}/${SESSION_ID}"

# Record the original directory so we can return for cleanup
ORIGINAL_DIR=$(pwd)
echo "WORKTREE_PATH=$WORKTREE_PATH"
```

Create the worktree with the feature branch in one call, through the `git` tool's `worktree` action (`action: "worktree"`, `sub: "add"`, `path: "$WORKTREE_PATH"`, `branch: "${BRANCH_TYPE}/${BRANCH_NAME}"`, `ref: "main"`). Do **NOT** run `git worktree add` through the `process` tool: the `git` tool is what sets the worktree-scoped cwd, and bypassing it via `process` leaves the cwd pointing at the main repo, so every subsequent path resolves wrong.

Verify the worktree was created and is the intended target before any further work. This is the single most important guard: every subsequent command must operate on the worktree, never on the main repo.

**Verify the worktree target** — Invoke the `git` tool with `action: "rev-parse"`, `flag: "--show-toplevel"`. The result must equal `$WORKTREE_PATH`. If it does not, abort.

**Verify the feature branch** — Invoke the `git` tool with `action: "branch"`, `sub: "list"`, `current: true`. The result must be `${BRANCH_TYPE}/${BRANCH_NAME}`. If it is not, abort.

---

## Step 3.6: Install Dependencies

After the worktree is created, install the project dependencies before any tests run. Follow `references/install-dependencies.md` for the full package-manager detection and install procedure. Do not assume npm — support any project and language loaded into madz. **Never swallow an install failure with `|| true`** — if any install command returns non-zero, abort the pipeline.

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

Follow `references/audit.md` — Step 5 section. It covers the four audit checks, the structured-decision pattern, and the iterate-up-to-3-times loop. Write findings to `/tmp/${SESSION_ID}-audit-results.md`.

**If no errors are found:**
- Proceed to Step 6

---

## Step 6: Commit & Push OpenSpec Files (worktree-aware)

**Purpose:** Lock the spec documents into a pull request before implementation begins.

Follow `references/commit-push.md` — Step 6 section. It covers the verify/stage/commit/push sequence and PR creation, all through the `git` tool.

**After reading the PR number, continue to Step 7.** Do not stop or wait for further input — the pipeline proceeds automatically.

---

## Step 6.5: Discover Related Tests

Before implementing, read existing tests to understand the project's testing conventions, patterns, and structure. This ensures new tests (if any are required by the tasks) follow the established style.

Follow `references/test-discovery.md` for the full procedure: identifying source files from the spec, finding related tests by the four rules, reading them for patterns, and writing a summary to `/tmp/${SESSION_ID}-test-patterns.md`.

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

**Run only the tests that cover the feature or fix being worked on** — not the full suite. The full suite runs in CI/CD. Use the test files discovered in Step 6.5 and run only those. Use the `TEST_CMD` detected in Step 3.6 for the project's ecosystem — do not hardcode `node --test`:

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

Follow `references/commit-push.md` — Step 7.5 section. It covers the verify/stage/commit/push sequence through the `git` tool.

**After the commit and push complete, continue to Step 8.** Do not stop or wait for further input — the pipeline proceeds automatically.

---

## Step 8: Verify Application Starts

After tasks are applied, verify the application actually starts without crashing. Use the `START_CMD` detected in Step 3.6 for the project's ecosystem — do not hardcode `npm start`.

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

Follow `references/audit.md` — Step 9 section. It covers the four audit checks, the `## Verdict` requirement, the structured-decision pattern, and the iterate-up-to-3-times loop. Write findings to `/tmp/${SESSION_ID}-audit-results.md`.

**If no errors are found:**
- Proceed to Step 10

---

## Step 10: Archive and Push (openspec-archive-change → worktree-aware push)

**Purpose:** Archive the OpenSpec change and push the archive (and any remaining implementation fixes from Step 9) to the open PR.

Follow `references/archive.md` for the full archive-with-retry procedure and the worktree-aware push. It covers the sync-prompt selection, spec-issue resolution on validation failure, archive verification, and the push sequence through the `git` tool.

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
# /tmp/${SESSION_ID}-pr-number.txt is never written — do not rely on it.
# Substitute the actual number read from the conversation here.
PR_NUMBER="<PR_NUMBER_VALUE>"
if [ -z "$PR_NUMBER" ]; then
  echo "ERROR: Could not capture PR_NUMBER from commit-push output."
  exit 1
fi
gh pr comment "$PR_NUMBER" --body "$(cat "/tmp/${SESSION_ID}-audit-results.md")" --repo "$GH_REPO"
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

Cleanup is the agent's responsibility. When the task completes, or when cleaning up after a failure or interruption, remove the worktree and all temp files as described in Step 3.5. Do not rely on a shell `trap` — explicitly clean up work files at the end of the task or during failure cleanup. Remove the worktree through the `git` tool's `worktree` action (`sub: "remove"`, `force: true`), never via `rm -rf` through the `process` tool.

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
- **Never chain `commit-push` from a worktree.** `commit-push` is not worktree-aware — it runs bare, unscoped git commands that resolve against the wrong repository when invoked from a worktree context, producing an orphan branch with an "initial" root commit at HEAD and a bare state in `.git/config`. Steps 6, 7.5, and 10 perform all git operations through the `git` tool, which resolves the worktree-scoped cwd automatically via `getWorktreeCwd()` and enforces the invariant guard (writes that resolve outside the active worktree are refused). `commit-push` is only safe when run against the main repo. See `references/commit-push.md`.
- **The pipeline is non-blocking.** After each step completes, the pipeline proceeds automatically. Do not wait for user confirmation between steps.
- **`openspec-apply-change` is resumable.** If interrupted by timeout or context limit, re-invoke with the same `CHANGE_NAME` to resume from where it left off.
