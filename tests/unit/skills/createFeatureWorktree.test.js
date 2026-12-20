import { describe, it } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Regression guard for issue 2522.
 *
 * The `create-feature` skill previously chained the `commit-push` skill to
 * commit and push implementation code. `commit-push` is not worktree-aware —
 * it runs bare, unscoped git commands that resolve against the wrong
 * repository when invoked from a worktree context, producing an orphan branch
 * with an "initial" root commit at HEAD and a bare state in `.git/config`.
 *
 * These tests assert the decoupling is in place: `create-feature` must perform
 * git operations inline, scoped to `$WORKTREE_PATH`, and must not chain
 * `commit-push`. They read the actual skill files from the repo so a future
 * regression that reintroduces the chain fails loudly.
 */

const REPO_ROOT = process.cwd();
const createFeature = readFileSync(
	join(REPO_ROOT, ".skills", "create-feature", "SKILL.md"),
	"utf8",
);
// The git-operation directives (action: "add"/"commit"/"push") live in the
// commit-push reference file after the progressive-disclosure split. Read it
// alongside SKILL.md so the decoupling contract is checked across both files.
const createFeatureCommitPush = readFileSync(
	join(REPO_ROOT, ".skills", "create-feature", "references", "commit-push.md"),
	"utf8",
);
const commitPush = readFileSync(join(REPO_ROOT, ".skills", "commit-push", "SKILL.md"), "utf8");

describe("create-feature worktree decoupling (issue 2522)", () => {
	it("does not chain commit-push in the git commit steps", () => {
		// The old skill invoked commit-push at Steps 6, 7.5, and 10 via phrases
		// like "via commit-push" and "Invoke the commit-push skill".
		assert.ok(
			!/via commit-push/.test(createFeature),
			"create-feature must not reference 'via commit-push'",
		);
		assert.ok(
			!/Invoke the `commit-push` skill/.test(createFeature),
			"create-feature must not instruct invoking the commit-push skill",
		);
	});

	it("scopes git operations to the worktree path", () => {
		// Every git operation in the commit steps must go through the `git`
		// tool, which resolves the worktree-scoped cwd via `getWorktreeCwd()`
		// and enforces the invariant guard. A bare `git commit`/`git add`/
		// `git push` (or a raw `git -C "$WORKTREE_PATH"`) would bypass that
		// resolution and could resolve against the wrong repository.
		// After the progressive-disclosure split, these directives live in the
		// commit-push reference file, so check both SKILL.md and that file.
		const gitOpsSource = `${createFeature}\n${createFeatureCommitPush}`;
		assert.ok(
			gitOpsSource.includes('action: "add"'),
			"create-feature must use the git tool to stage in the worktree",
		);
		assert.ok(
			gitOpsSource.includes('action: "commit"'),
			"create-feature must use the git tool to commit in the worktree",
		);
		assert.ok(
			gitOpsSource.includes('action: "push"'),
			"create-feature must use the git tool to push from the worktree",
		);
		assert.ok(
			!/git -C "\$WORKTREE_PATH" (add|commit|push)/.test(gitOpsSource),
			"create-feature must not use raw git -C scoping for add/commit/push",
		);
	});

	it("explicitly warns against chaining commit-push from a worktree", () => {
		assert.ok(
			/Never chain `commit-push` from a worktree/.test(createFeature),
			"create-feature must explicitly forbid chaining commit-push",
		);
	});

	it("commit-push declares it is not worktree-aware", () => {
		assert.ok(
			/NOT WORKTREE-AWARE/.test(commitPush),
			"commit-push must declare it is not worktree-aware",
		);
	});

	it("appends a Closes line to the PR body when ISSUE_ID is set", () => {
		// Regression guard for issue 2686. The worktree-aware commit-push
		// reference previously dropped the `Closes #<issue>` line entirely, so
		// PRs created via the create-feature pipeline left the source issue
		// open after merge. It must mirror the standalone commit-push/SKILL.md
		// logic: when ISSUE_ID is set, append `Closes #$ISSUE_ID` to the body
		// file before creating the PR.
		assert.ok(
			/if \[ -n "\$ISSUE_ID" \]/.test(createFeatureCommitPush),
			"create-feature commit-push reference must guard on ISSUE_ID",
		);
		assert.ok(
			/Closes #\$ISSUE_ID/.test(createFeatureCommitPush),
			"create-feature commit-push reference must append 'Closes #$ISSUE_ID'",
		);
	});
});
