---
name: update-semver
description: Audits the delta between HEAD and the tag matching the current package.json version, decides if it's a major/minor/patch bump, updates package.json, runs npm i and npm run changelog, then triggers commit-push, enables auto-merge on the PR, and announces the new version. Does NOT create a git tag — that is handled by the separate git-tag skill after the PR merges.
license: BSD 3-Clause
compatibility: Requires Node.js 24+, npm, git CLI with remote access, gh CLI for PR management, and git worktree support. Must be run from the project root directory containing package.json.
metadata:
  agent: coding
---

# Update Semver

> **⚠️ EXECUTION RULE:** Every code block in this skill is a shell command to **execute**. Do not print them as text, explain them, or treat them as examples — run them directly.

> **⚠️ NETWORK EGRESS RULE:** Shell commands that call `gh` (or any network service) must be executed with network egress enabled. The `restrictedProcess` tool denies network by default, so `gh` calls fail with a connection error unless `network: true` is passed.

> **⚠️ NETWORK EGRESS REQUIREMENT:** CLI commands in this skill that hit network services (`npm install`, `npm run changelog`, `gh pr create`, `gh pr merge`) must be executed with network egress enabled. The `restrictedProcess` tool denies network by default, so these fail with a connection error unless `network: true` is passed.

> **⚠️ WORKTREE SCOPING RULE (CRITICAL):** Each code block in this skill runs in a **fresh shell invocation**. A `cd` in one block does **NOT** persist to the next. Never assume you are still in the worktree. Every command that touches the worktree (git, openspec, npm) MUST be explicitly scoped to `$WORKTREE_PATH`:
> - **Worktree create & remove MUST go through the `git` tool's `worktree` action** (`action: "worktree"`, `sub: "add"` / `sub: "remove"`), never through a raw shell command via the `process` tool. The `git` tool is what sets and clears the worktree-scoped cwd; bypassing it via `process` leaves the cwd pointing at the main repo and every subsequent path resolves wrong.
> - **All git operations in the worktree MUST go through the `git` tool** (e.g. `git` tool with `action: "add"`, `action: "commit"`, `action: "push"`, `action: "status"`, `action: "rev-parse"`, `action: "branch"`, `action: "log"`, `action: "describe"`, `action: "tag"`). The git tool resolves the worktree-scoped cwd automatically via `getWorktreeCwd()`. Do NOT use raw shell `git -C "$WORKTREE_PATH"` commands — they bypass the tool's invariant guard and the worktree-scoped cwd resolution.
> - For openspec/npm/other tools: prefix with `cd "$WORKTREE_PATH" && <command>`.
> - Before any git/openspec/npm command, confirm the target via the git tool: `rev-parse` with `flag: "--show-toplevel"` must print `$WORKTREE_PATH`. If it does not, abort — you are about to operate on the wrong repository.
> - **Never** run git write operations against the main repo (`$PROJECT_ROOT`) after the worktree is created. All release work happens in the worktree only. The git tool's invariant guard enforces this: writes that resolve outside the active worktree are refused.

You are the release conductor. The version number is the promise you make to the world. Treat it with precision. Follow these steps in order.

## Step 1: Ensure Clean State & Create Isolated Worktree

Before touching any files, create a dedicated git worktree so the release work is isolated from the main working tree. This keeps `main` pristine and gives the PR a clear home.

**Capture the project root and repository info (needed for worktree paths and gh commands):**

Invoke the `git` tool with `action: "rev-parse"`, `flag: "--show-toplevel"` to capture `PROJECT_ROOT`, and `action: "remote"`, `sub: "get-url"`, `remote: "origin"` to capture `GIT_REMOTE` (the result's `url` field). Then parse the repo:

```bash
# PROJECT_ROOT and GIT_REMOTE are captured from the git tool results.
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

**Ensure we are on main** — Invoke the `git` tool with `action: "branch"`, `sub: "list"`, `current: true`. If the result is not `main`, invoke the `git` tool with `action: "checkout"`, `branch: "main"`, then `action: "pull"`, `remote: "origin"`.

**Verify the working tree is clean** — Invoke the `git` tool with `action: "status"`. If there are uncommitted changes, report them and stop. Do not proceed with a dirty tree.

**Capture a unique session identifier** so that multiple instances (e.g., subagents) can run in parallel without file collisions:

```bash
# Portable: works in Alpine, minimal images, and standard Linux
# Generates 8 random hex chars from /dev/urandom, falls back to $RANDOM if unavailable
SESSION_ID=$(head -c 8 /dev/urandom 2>/dev/null | od -An -tx1 | tr -d ' \n' || echo $RANDOM$RANDOM$RANDOM)
echo "SESSION_ID=$SESSION_ID"
```

**Create the isolated worktree with the release branch in one call:**

**Create the worktree through the `git` tool's `worktree` action** — `git` tool with `action: "worktree"`, `sub: "add"`, `path: "$WORKTREE_PATH"`, `branch: "$BRANCH"`, `ref: "main"`. Do **NOT** run `git worktree add` through the `process` tool: the `git` tool is what sets the worktree-scoped cwd, and bypassing it via `process` leaves the cwd pointing at the main repo, so every subsequent path resolves wrong.

```bash
WORKTREE_PATH="${WORKTREES_DIR}/${SESSION_ID}"

# Deterministic release branch for this release. This gives the PR a clear home.
TIMESTAMP=$(date -u +"%Y-%m-%dT%H-%M-%SZ")
BRANCH="chore/update-semver-${TIMESTAMP}"
echo "Branch: $BRANCH"

# Record the original directory so we can return for cleanup
ORIGINAL_DIR=$(pwd)
echo "WORKTREE_PATH=$WORKTREE_PATH"
```

The timestamp uses ISO 8601 format in UTC. Colons are replaced with dashes (`%H-%M-%S` instead of `%H:%M:%S`) to ensure filesystem compatibility.

Verify the worktree was created and is the intended target before any further work. This is the single most important guard: every subsequent command must operate on the worktree, never on the main repo.

**Verify the worktree target** — Invoke the `git` tool with `action: "rev-parse"`, `flag: "--show-toplevel"`. The result must equal `$WORKTREE_PATH`. If it does not, abort.

**Verify the release branch** — Invoke the `git` tool with `action: "branch"`, `sub: "list"`, `current: true`. The result must be `$BRANCH`. If it is not, abort.

**All subsequent steps run against the worktree.** Do NOT rely on `cd` persisting — each code block is a fresh shell. Use the git tool for all git operations (it resolves the worktree-scoped cwd automatically):

- Git: use the `git` tool (e.g. `action: "log"`, `action: "describe"`, `action: "tag"`, etc.)
- openspec/npm/other: `cd "$WORKTREE_PATH" && <command>`

**Cleanup:** When the task completes, or when cleaning up after a failure or interruption, the agent must remove the worktree. Do not rely on a shell `trap` — explicitly clean up work files at the end of the task or during failure cleanup. **Remove the worktree through the `git` tool's `worktree` action** (`action: "worktree"`, `sub: "remove"`, `path: "$WORKTREE_PATH"`, `force: true`) — never via `rm -rf` through the `process` tool, since the `git` tool is what clears the worktree-scoped cwd. Return to `$ORIGINAL_DIR`.

## Step 2: Read the Current Version

Extract the version from `package.json` using `jq` for precision:

```bash
CURRENT_VERSION=$(cd "$WORKTREE_PATH" && jq -r '.version' package.json)
echo "CURRENT_VERSION=$CURRENT_VERSION"
```

If `jq` is unavailable, fall back to `grep`:

```bash
CURRENT_VERSION=$(cd "$WORKTREE_PATH" && grep '"version"' package.json | head -1 | sed 's/.*: *"\([^"]*\)".*/\1/')
echo "CURRENT_VERSION=$CURRENT_VERSION"
```

## Step 3: Find the Last Tag

The tag to compare against is the most recent tag on the current branch — the actual last release.

Invoke the `git` tool with `action: "describe"`, `ref: "HEAD"`. The tool resolves the worktree-scoped cwd automatically and returns a `tag` field (null when no tag is reachable):

```bash
# TARGET_TAG is captured from the git tool's describe result (the `tag` field).
echo "TARGET_TAG=$TARGET_TAG"
```

If no tag exists, set `TARGET_TAG=""` and use the entire history as the delta.

## Step 4: Audit the Delta

Collect commit messages between the target tag and HEAD:

Invoke the `git` tool with `action: "log"`, `ref: "${TARGET_TAG}..HEAD"`, `subject: true` (or `action: "log"`, `limit: 50`, `subject: true` if no tag). The tool resolves the worktree-scoped cwd automatically and returns a `subjects` array:

```bash
# COMMITS is captured from the git tool's log result (the `subjects` array).
echo "COMMITS=$COMMITS"
```

## Step 5: Decide the Bump

Analyze the commit messages using **Conventional Commits** semantics. Apply the **highest** bump found, accounting for reverts:

| Commit prefix | Bump |
|---|---|
| `feat:` | **minor** |
| `fix:` | **patch** |
| `BREAKING CHANGE` or `!` after type/scope | **major** |
| `perf:` | **minor** (performance improvements are treated as features) |
| `refactor:`, `chore:`, `docs:`, `style:`, `test:` | **no bump** |
| `Revert "feat: ..."` | **cancels** the corresponding `feat:` |
| `Revert "fix: ..."` | **cancels** the corresponding `fix:` |

**Decision rules:**
1. Count `feat:` commits and `Revert "feat: ..."` commits. Net features = feat count minus revert count.
2. Count `fix:` commits and `Revert "fix: ..."` commits. Net fixes = fix count minus revert count.
3. If net features > 0 → **minor**
4. If net fixes > 0 (and no net features) → **patch**
5. If no version-relevant commits but commits exist → **patch** (maintenance release)
6. If no commits at all → **abort** (nothing to release)

Implement the counting and bump decision:

```bash
# Count commit types (excluding merge commits and reverts)
# Patterns match both "type:" and "type(scope):" conventional commit formats
FEAT_COUNT=$(echo "$COMMITS" | grep -cE "^feat(\(|:)" || true)
FIX_COUNT=$(echo "$COMMITS" | grep -cE "^fix(\(|:)" || true)
PERF_COUNT=$(echo "$COMMITS" | grep -cE "^perf(\(|:)" || true)
BREAKING_COUNT=$(echo "$COMMITS" | grep -cE "(BREAKING CHANGE|!:)" || true)
REVERT_FEAT_COUNT=$(echo "$COMMITS" | grep -cE '^Revert "feat' || true)
REVERT_FIX_COUNT=$(echo "$COMMITS" | grep -cE '^Revert "fix' || true)
REVERT_PERF_COUNT=$(echo "$COMMITS" | grep -cE '^Revert "perf' || true)

# Net counts after reverts
NET_FEAT=$((FEAT_COUNT - REVERT_FEAT_COUNT))
NET_FIX=$((FIX_COUNT - REVERT_FIX_COUNT))
NET_PERF=$((PERF_COUNT - REVERT_PERF_COUNT))

# Determine bump
if [ "$BREAKING_COUNT" -gt 0 ]; then
  BUMP="major"
  REASON="$BREAKING_COUNT breaking change(s)"
elif [ "$NET_FEAT" -gt 0 ] || [ "$NET_PERF" -gt 0 ]; then
  BUMP="minor"
  REASON="$NET_FEAT unreverted feat(s), $NET_PERF unreverted perf(s)"
elif [ "$NET_FIX" -gt 0 ]; then
  BUMP="patch"
  REASON="$NET_FIX unreverted fix(es)"
elif [ -n "$COMMITS" ]; then
  BUMP="patch"
  REASON="no version-relevant commits ($(echo "$COMMITS" | wc -l) commits)"
else
  echo "No commits to release. Aborting."
  exit 1
fi

**Structured decision:** If the harness provides a structured-decision tool (e.g., `decision`), use it to pick the bump instead of reasoning it out manually. Feed the commit delta as state.

```
Question: "What semver bump should this release get?"
Type: choice
Options: major, minor, patch, none
Criteria:
  major = BREAKING CHANGE or `!` after type/scope
  minor = net feat > 0 or perf commits
  patch = net fix > 0 or no version-relevant commits
  none  = no commits at all
Example answer: minor
```

Interpret the returned label directly. Fall back to the counting rules above if no decision tool is available.

# Compute new version using POSIX-compatible field splitting
MAJOR=$(echo "$CURRENT_VERSION" | cut -d. -f1)
MINOR=$(echo "$CURRENT_VERSION" | cut -d. -f2)
PATCH=$(echo "$CURRENT_VERSION" | cut -d. -f3)
case "$BUMP" in
  major) NEW_VERSION="$((MAJOR + 1)).0.0" ;;
  minor) NEW_VERSION="${MAJOR}.$((MINOR + 1)).0" ;;
  patch) NEW_VERSION="${MAJOR}.${MINOR}.$((PATCH + 1))" ;;
esac

echo "Bump: $BUMP ($REASON)"
echo "Version: $CURRENT_VERSION → $NEW_VERSION"
echo "NEW_VERSION=$NEW_VERSION"
echo "BUMP=$BUMP"
```

## Step 6: Update package.json

Replace the version in `package.json` with the new semver value. Use `jq` for precision:

```bash
# Use the $NEW_VERSION variable computed in Step 5 — do not substitute a literal token.
cd "$WORKTREE_PATH" && jq --arg v "$NEW_VERSION" '.version = $v' package.json > package.json.tmp && mv package.json.tmp package.json
```

If `jq` is unavailable, fall back to `sed` — but verify there's only one version field:

```bash
VERSION_COUNT=$(cd "$WORKTREE_PATH" && grep -c '"version"' package.json)
if [ "$VERSION_COUNT" -ne 1 ]; then
  echo "ERROR: Found $VERSION_COUNT version fields in package.json. Cannot proceed safely."
  exit 1
fi
cd "$WORKTREE_PATH" && sed "s/\"version\": \"[^\"]*\"/\"version\": \"$NEW_VERSION\"/" package.json > package.json.tmp && mv package.json.tmp package.json
```

Verify the change:
```bash
cd "$WORKTREE_PATH" && jq -r '.version' package.json
```

## Step 7: Install, Build, and Generate Changelog

```bash
# Detect the package manager from lockfiles/manifests so the install, build,
# and changelog commands are correct for the ecosystem — do not hardcode npm.
PKG_MANAGER="npm"
if [ -f "pnpm-lock.yaml" ]; then PKG_MANAGER="pnpm"; fi
if [ -f "yarn.lock" ]; then PKG_MANAGER="yarn"; fi
# bun is not installed in the container; only select it if the binary is present.
if { [ -f "bun.lockb" ] || [ -f "bun.lock" ]; } && command -v bun >/dev/null 2>&1; then PKG_MANAGER="bun"; fi

cd "$WORKTREE_PATH" && "$PKG_MANAGER" install --ignore-scripts
if [ $? -ne 0 ]; then
  echo "ERROR: $PKG_MANAGER install failed. Aborting."
  exit 1
fi

# Run build if the script exists — MUST succeed if present
if cd "$WORKTREE_PATH" && jq -e '.scripts.build' package.json > /dev/null 2>&1; then
  echo "Build script detected. Running build..."
  cd "$WORKTREE_PATH" && "$PKG_MANAGER" run build
  if [ $? -ne 0 ]; then
    echo "ERROR: Build script failed. Aborting — cannot release a broken build."
    exit 1
  fi
  echo "Build succeeded."
fi

# Generate the changelog using the package manager's changelog script.
# auto-changelog resolves the repo's compare/PR links via the `origin` git remote
# (`git config --get remote.origin.url`). In an isolated worktree that remote is
# not reliably resolvable, so it would emit `Warning: Git remote origin was not
# found` and write a near-empty CHANGELOG.md. Pass explicit URL templates derived
# from the repository's origin remote (GH_REPO) so the changelog is always full,
# independent of the worktree's git remote.
cd "$WORKTREE_PATH" && "$PKG_MANAGER" run changelog -- --commit-url "https://github.com/${GH_REPO}/commit/{id}" --issue-url "https://github.com/${GH_REPO}/issues/{id}" --merge-url "https://github.com/${GH_REPO}/pull/{id}" --compare-url "https://github.com/${GH_REPO}/compare/{from}...{to}"
if [ $? -ne 0 ]; then
  echo "WARNING: changelog generation failed. Continuing without changelog update."
fi
```

This installs dependencies (ensuring lockfile is current), runs `build` if the project has one (**must succeed** if present — a broken build is a broken release), and generates an updated `CHANGELOG.md`. The `--ignore-scripts` flag prevents postinstall scripts from running during the version bump. If the install fails, abort immediately — do not proceed to commit a broken state. The package manager is detected from lockfiles, so the skill works for npm, pnpm, yarn, and bun projects rather than assuming npm.

## Step 8: Commit, Push, and Open PR

**Do not chain `commit-push`.** It is not worktree-aware and corrupts the main repo when invoked from a worktree context. All git operations here go through the `git` tool, which resolves the worktree-scoped cwd automatically.

1. **Verify the target** — Invoke the `git` tool with `action: "rev-parse"`, `flag: "--show-toplevel"`. The result must equal `$WORKTREE_PATH`. If it does not, abort.

2. **Stage all files** — Invoke the `git` tool with `action: "add"`, `all: true`. Nothing left behind.

3. **Commit** — Invoke the `git` tool with `action: "commit"`, `message: "chore: release v$NEW_VERSION"`, `noVerify: true`. The release commit skips the pre-commit hook because the changelog and version bump are the release artifacts; CI validates the result.

4. **Push** — Invoke the `git` tool with `action: "push"`, `setUpstream: true`, `branch: "$BRANCH"`, `remote: "origin"`.

5. **Open a PR** — Determine the repo dynamically (invoke the `git` tool with `action: "remote"`, `sub: "get-url"`, `remote: "origin"` and parse owner/repo), then create the PR:

```bash
PR_URL=$(gh pr create --title "chore: release v$NEW_VERSION" --body "Release v$NEW_VERSION.\n\nBump: $BUMP ($REASON)\nFrom: ${TARGET_TAG:-initial}\nChangelog: updated" --base main --head "$BRANCH" --repo "$GH_REPO")
PR_NUMBER=$(echo "$PR_URL" | sed 's/.*\/pull\///')
echo "PR_NUMBER=$PR_NUMBER"
echo "PR_URL=$PR_URL"
```

**After the PR is created, continue to Step 9.** Do not stop or wait for further input — the pipeline proceeds automatically.

## Step 9: Enable Auto-Merge

After the PR is created, enable auto-merge on it with **squash** merge. Extract the PR number from the Step 8 output (look for `PR_NUMBER=<number>` printed as structured output), then enable auto-merge:

```bash
# Include --repo so the command works from a worktree or any directory.
gh pr merge "$PR_NUMBER" --auto --squash --repo "$GH_REPO"
echo "Auto-merge: ENABLED (squash)"

# Verify auto-merge was enabled successfully
AUTO_MERGE=$(gh pr view "$PR_NUMBER" --json autoMergeRequest --jq '.autoMergeRequest != null' 2>/dev/null || true)
if [ "$AUTO_MERGE" != "true" ]; then
  echo "WARNING: Auto-merge may not be enabled for PR #$PR_NUMBER (state: $AUTO_MERGE)."
else
  echo "Auto-merge verified for PR #$PR_NUMBER."
fi
```

If auto-merge fails (e.g., repo settings don't support it), report the error and advise manual merge.

## Step 10: Announce the New Version

Print a final announcement:

```
Version $NEW_VERSION is live.

Branch: $BRANCH
PR: $PR_URL
Bump: $BUMP ($(echo "$COMMITS" | wc -l) commits analyzed)
From: ${TARGET_TAG:-initial}
Changelog: updated

The world gets a new version.
```

## Examples

```
User: update-semver

Agent: Creating release branch: chore/update-semver-2026-08-15T10-30-00Z
Current version: 1.34.0
Last tag: 1.34.0
Delta: 12 commits

Bump: minor (3 feat: commits found)
Version: 1.34.0 → 1.35.0

Updated package.json to 1.35.0
npm install: success
Build: success
Changelog: updated

commit-push: PR #456 created
Auto-merge: ENABLED (squash)

Version 1.35.0 is live.

Branch: chore/update-semver-2026-08-15T10-30-00Z
PR: https://github.com/avoidwork/madz/pull/456
Bump: minor (3 commits analyzed)
From: 1.34.0
Changelog: updated

The world gets a new version.
```

## Gotchas

- **Worktree isolation.** All release work happens in an isolated worktree created in Step 1. The worktree is a sibling of the repo root (e.g., `madz.worktrees/<SESSION_ID>/`), not nested inside it — this avoids the nested-repo footgun and keeps `main` pristine.
- **Cleanup is the agent's responsibility.** When the task completes, or when cleaning up after a failure or interruption, remove the worktree as described in Step 1. Do not rely on a shell `trap` — explicitly clean up work files at the end of the task or during failure cleanup. Remove the worktree through the `git` tool's `worktree` action (`sub: "remove"`, `force: true`), never via `rm -rf` through the `process` tool.
- **Session IDs prevent collisions.** When running multiple instances (e.g., subagents), always use a unique `SESSION_ID` to avoid worktree path collisions.
- **Never chain `commit-push`.** It is not worktree-aware and corrupts the main repo when invoked from a worktree context. Step 8 performs all git operations inline through the `git` tool, which resolves the worktree-scoped cwd automatically and enforces the invariant guard.
- **Never commit directly to `main`.** The release branch is created with the worktree in Step 1; `main` is never modified directly.

---
