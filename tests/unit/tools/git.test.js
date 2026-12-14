import { describe, it } from "node:test";
import assert from "node:assert";
import path from "node:path";
import { git, gitImpl } from "../../../src/tools/git/index.js";
import { setProjectCwd } from "../../../src/workspace/project.js";

describe("tools - git", () => {
	describe("Zod schema validation", () => {
		it("validates all 21 actions", () => {
			const actions = [
				"status",
				"diff",
				"log",
				"branch",
				"add",
				"commit",
				"push",
				"pull",
				"checkout",
				"merge",
				"rebase",
				"stash",
				"show",
				"tag",
				"worktree",
				"remote",
				"rev-parse",
				"ls-remote",
				"fetch",
				"describe",
			];
			for (const action of actions) {
				const result = git.schema.safeParse({ action });
				assert.ok(result.success, `action '${action}' should be valid`);
			}
		});

		it("rejects invalid action", () => {
			const result = git.schema.safeParse({ action: "invalid" });
			assert.strictEqual(result.success, false);
		});

		it("rejects missing action", () => {
			const result = git.schema.safeParse({});
			assert.strictEqual(result.success, false);
		});

		it("accepts action-specific params", () => {
			const result = git.schema.safeParse({
				action: "commit",
				message: "feat: test",
				path: "src/",
				branch: "main",
				remote: "origin",
				ref: "HEAD",
				limit: 10,
			});
			assert.ok(result.success);
		});

		it("accepts worktree subcommands", () => {
			for (const sub of ["add", "remove", "list", "prune"]) {
				const input = { action: "worktree", sub };
				if (sub === "add") {
					input.path = "/tmp/worktree";
					input.branch = "feature";
					input.ref = "main";
				}
				const result = git.schema.safeParse(input);
				assert.ok(result.success, `worktree sub '${sub}' should be valid`);
			}
		});

		it("accepts remote subcommands", () => {
			for (const sub of ["get-url", "add", "set-url"]) {
				const result = git.schema.safeParse({ action: "remote", sub });
				assert.ok(result.success, `remote sub '${sub}' should be valid`);
			}
		});

		it("accepts rev-parse flags", () => {
			for (const flag of ["--show-toplevel", "--abbrev-ref", "--short"]) {
				const result = git.schema.safeParse({ action: "rev-parse", flag });
				assert.ok(result.success, `rev-parse flag '${flag}' should be valid`);
			}
		});

		it("accepts diff mode flags", () => {
			for (const flag of ["cached", "nameOnly", "stat", "patch", "numstat"]) {
				const result = git.schema.safeParse({ action: "diff", [flag]: true });
				assert.ok(result.success, `diff flag '${flag}' should be valid`);
			}
		});

		it("accepts log subject flag", () => {
			const result = git.schema.safeParse({ action: "log", subject: true });
			assert.ok(result.success, "log subject flag should be valid");
		});

		it("accepts tag pattern", () => {
			const result = git.schema.safeParse({ action: "tag", pattern: "1.*" });
			assert.ok(result.success, "tag pattern should be valid");
		});

		it("accepts ls-remote tags flag", () => {
			const result = git.schema.safeParse({ action: "ls-remote", tags: true });
			assert.ok(result.success, "ls-remote tags flag should be valid");
		});

		it("accepts checkout detach flag", () => {
			const result = git.schema.safeParse({ action: "checkout", detach: true });
			assert.ok(result.success, "checkout detach flag should be valid");
		});

		it("accepts branch create flag", () => {
			const result = git.schema.safeParse({ action: "branch", create: true, branch: "feature" });
			assert.ok(result.success, "branch create flag should be valid");
		});

		it("accepts worktree existing flag", () => {
			const result = git.schema.safeParse({
				action: "worktree",
				sub: "add",
				path: "/tmp/worktree",
				branch: "feature",
				ref: "main",
				existing: true,
			});
			assert.ok(result.success, "worktree existing flag should be valid");
		});
	});
});

describe("tools - git cwd resolution", () => {
	it("git status succeeds against the selected project cwd", async () => {
		const repoRoot = process.cwd();
		setProjectCwd(repoRoot);
		try {
			const result = await gitImpl({ action: "status" }, {});
			assert.strictEqual(result.ok, true);
			assert.ok(result.branch);
		} finally {
			setProjectCwd("");
		}
	});

	it("explicit options.cwd overrides the project cwd", async () => {
		setProjectCwd(path.join(process.cwd(), "tmp", "nonexistent-project"));
		try {
			const result = await gitImpl({ action: "status" }, { cwd: process.cwd() });
			assert.strictEqual(result.ok, true);
			assert.ok(result.branch);
		} finally {
			setProjectCwd("");
		}
	});

	it("explicit input.cwd overrides the project cwd", async () => {
		setProjectCwd(path.join(process.cwd(), "tmp", "nonexistent-project"));
		try {
			const result = await gitImpl({ action: "status", cwd: process.cwd() });
			assert.strictEqual(result.ok, true);
			assert.ok(result.branch);
		} finally {
			setProjectCwd("");
		}
	});

	it("falls back to config.cwd when no project is active", async () => {
		setProjectCwd("");
		const result = await gitImpl({ action: "status" }, {});
		assert.strictEqual(result.ok, true);
		assert.ok(result.branch);
	});

	it("handles a direct call with no input argument", async () => {
		const result = await gitImpl();
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("Unknown action"), `Got: ${result.error}`);
	});
});
