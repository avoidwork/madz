import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
	discovery,
	discoveryImpl,
	lsImpl,
	globImpl,
	grepImpl,
	nativeSearch,
	resolveBaseDir,
	resolveFilePath,
} from "../../../src/tools/discovery/index.js";
import { setProjectCwd } from "../../../src/workspace/project.js";

const TEST_DIR = join(process.cwd(), "memory", "__test_discovery__");
const ALLOWED_PATHS = [TEST_DIR];

function setupTestFiles() {
	mkdirSync(TEST_DIR, { recursive: true });
}

function cleanupTestFiles() {
	try {
		rmSync(TEST_DIR, { recursive: true, force: true });
	} catch {
		// ignore
	}
}

function getOptions() {
	return { allowedPaths: ALLOWED_PATHS, maxReadSize: 1024 * 1024 };
}

describe("tools - discovery", () => {
	before(setupTestFiles);
	after(cleanupTestFiles);

	describe("schema validation", () => {
		it("accepts a valid ls action", () => {
			const result = discovery.schema.safeParse({ action: "ls", path: "/tmp/x" });
			assert.strictEqual(result.success, true);
		});

		it("accepts a valid glob action", () => {
			const result = discovery.schema.safeParse({
				action: "glob",
				path: "/tmp/x",
				pattern: "**/*.js",
			});
			assert.strictEqual(result.success, true);
		});

		it("accepts a valid grep action", () => {
			const result = discovery.schema.safeParse({ action: "grep", path: "/tmp/x", pattern: "foo" });
			assert.strictEqual(result.success, true);
		});

		it("rejects an unknown action", () => {
			const result = discovery.schema.safeParse({ action: "read", path: "/tmp/x" });
			assert.strictEqual(result.success, false);
		});

		it("rejects a missing action", () => {
			const result = discovery.schema.safeParse({ path: "/tmp/x" });
			assert.strictEqual(result.success, false);
		});

		it("accepts all valid actions", () => {
			for (const action of ["ls", "glob", "grep"]) {
				const result = discovery.schema.safeParse({ action, path: "/tmp/x" });
				assert.strictEqual(result.success, true, `action ${action} should be valid`);
			}
		});
	});

	describe("path validation", () => {
		it("denies a path outside the sandbox allowlist", async () => {
			const result = await lsImpl({ path: "/etc/passwd" }, getOptions());
			assert.strictEqual(result.ok, false);
			assert.match(result.error, /Access denied/);
		});

		it("allows a path inside the sandbox allowlist", async () => {
			const dir = join(TEST_DIR, "allowed");
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, "a.txt"), "a");
			const result = await lsImpl({ path: dir }, getOptions());
			assert.strictEqual(result.ok, true);
			assert.ok(result.entries.includes("a.txt"));
		});
	});

	describe("default path resolution", () => {
		it("resolveBaseDir falls back to config.cwd when no project is active", () => {
			setProjectCwd("");
			const base = resolveBaseDir();
			assert.strictEqual(typeof base, "string");
			assert.ok(base.length > 0);
		});

		it("resolveBaseDir prefers the active project cwd", () => {
			setProjectCwd("/tmp/project-a");
			assert.strictEqual(resolveBaseDir(), "/tmp/project-a");
			setProjectCwd("");
		});

		it("resolveFilePath returns the base dir when path is omitted", () => {
			setProjectCwd("/tmp/project-a");
			assert.strictEqual(resolveFilePath(), "/tmp/project-a");
			setProjectCwd("");
		});

		it("resolveFilePath resolves a relative path against the project cwd", () => {
			setProjectCwd("/tmp/project-a");
			assert.strictEqual(resolveFilePath("src/index.js"), "/tmp/project-a/src/index.js");
			setProjectCwd("");
		});

		it("resolveFilePath leaves an absolute path unchanged", () => {
			setProjectCwd("/tmp/project-a");
			assert.strictEqual(resolveFilePath("/etc/passwd"), "/etc/passwd");
			setProjectCwd("");
		});

		it("lsImpl defaults to the active project cwd when path is omitted", async () => {
			const projectDir = join(TEST_DIR, "default-ls");
			mkdirSync(projectDir, { recursive: true });
			writeFileSync(join(projectDir, "a.txt"), "a");
			setProjectCwd(projectDir);
			const result = await lsImpl({ action: "ls" }, getOptions());
			assert.strictEqual(result.ok, true);
			assert.ok(result.entries.includes("a.txt"));
			setProjectCwd("");
		});
	});

	describe("ls action", () => {
		it("lists directory entries", async () => {
			const dir = join(TEST_DIR, "lsdir");
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, "a.txt"), "a");
			writeFileSync(join(dir, "b.txt"), "b");
			const result = await lsImpl({ path: dir }, getOptions());
			assert.strictEqual(result.ok, true);
			assert.ok(result.entries.includes("a.txt"));
			assert.ok(result.entries.includes("b.txt"));
		});
	});

	describe("glob action", () => {
		it("matches files by glob pattern", async () => {
			const dir = join(TEST_DIR, "globdir");
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, "one.js"), "x");
			writeFileSync(join(dir, "two.js"), "x");
			writeFileSync(join(dir, "three.txt"), "x");
			const result = await globImpl({ path: dir, pattern: "**/*.js" }, getOptions());
			assert.strictEqual(result.ok, true);
			assert.ok(result.matches.some((m) => m.includes("one.js")));
			assert.ok(result.matches.some((m) => m.includes("two.js")));
			assert.ok(!result.matches.some((m) => m.includes("three.txt")));
		});

		it("returns no matches for an empty glob", async () => {
			const dir = join(TEST_DIR, "globempty");
			mkdirSync(dir, { recursive: true });
			const result = await globImpl({ path: dir, pattern: "**/*.xyz" }, getOptions());
			assert.strictEqual(result.ok, true);
			assert.deepStrictEqual(result.matches, []);
		});
	});

	describe("grep action", () => {
		it("finds matching lines", async () => {
			const dir = join(TEST_DIR, "grepdir");
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, "a.txt"), "foo\nbar\nbaz\n");
			const result = await grepImpl({ path: dir, pattern: "bar" }, getOptions());
			assert.strictEqual(result.ok, true);
			assert.ok(result.matches.some((m) => m.includes("bar")));
			assert.ok(result.count > 0);
		});

		it("returns no matches when nothing matches", async () => {
			const dir = join(TEST_DIR, "grepdir2");
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, "a.txt"), "foo\n");
			const result = await grepImpl({ path: dir, pattern: "zzz" }, getOptions());
			assert.strictEqual(result.ok, true);
			assert.deepStrictEqual(result.matches, []);
			assert.strictEqual(result.count, 0);
		});

		it("uses native search as the fallback when rg is unavailable", async () => {
			const dir = join(TEST_DIR, "grepdir3");
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, "a.txt"), "alpha\nbeta\ngamma\n");
			const result = await nativeSearch("beta", dir, 20);
			assert.strictEqual(result.ok, true);
			assert.ok(result.matches.some((m) => m.includes("beta")));
			assert.ok(result.count > 0);
		});

		it("validates path against the sandbox allowlist", async () => {
			const result = await grepImpl({ path: "/etc/passwd", pattern: "root" }, getOptions());
			assert.strictEqual(result.ok, false);
			assert.match(result.error, /Access denied/);
		});

		it("reports the true match count even when truncated by maxResults", async () => {
			const dir = join(TEST_DIR, "grepcount");
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, "a.txt"), Array(100).fill("foo").join("\n"));
			const result = await grepImpl({ path: dir, pattern: "foo", maxResults: 10 }, getOptions());
			assert.strictEqual(result.ok, true);
			assert.strictEqual(result.count, 100);
			assert.strictEqual(result.matches.length, 10);
		});

		it("returns an empty result for no matches without erroring", async () => {
			const dir = join(TEST_DIR, "grepnomatch");
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, "a.txt"), "foo\n");
			const result = await grepImpl({ path: dir, pattern: "nomatch_xyz" }, getOptions());
			assert.strictEqual(result.ok, true);
			assert.deepStrictEqual(result.matches, []);
			assert.strictEqual(result.count, 0);
		});

		it("nativeSearch returns an error for an invalid regex instead of throwing", async () => {
			const dir = join(TEST_DIR, "grepbadregex");
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, "a.txt"), "foo\n");
			const result = await nativeSearch("[", dir, 20);
			assert.strictEqual(result.ok, false);
			assert.match(result.error, /Invalid search pattern/);
		});

		it("matches case-insensitively when ignoreCase is set", async () => {
			const dir = join(TEST_DIR, "grepcase");
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, "a.txt"), "Foo\nBAR\nbaz\n");
			const result = await grepImpl({ path: dir, pattern: "foo", ignoreCase: true }, getOptions());
			assert.strictEqual(result.ok, true);
			assert.ok(
				result.matches.some((m) => m.includes("Foo")),
				"should match Foo case-insensitively",
			);
			assert.ok(result.count > 0);
		});

		it("does not match case-insensitively when ignoreCase is not set", async () => {
			const dir = join(TEST_DIR, "grepcase2");
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, "a.txt"), "Foo\nBAR\nbaz\n");
			const result = await grepImpl({ path: dir, pattern: "foo" }, getOptions());
			assert.strictEqual(result.ok, true);
			assert.ok(
				!result.matches.some((m) => m.includes("Foo")),
				"should not match Foo case-sensitively",
			);
		});

		it("nativeSearch matches case-insensitively when ignoreCase is set", async () => {
			const dir = join(TEST_DIR, "grepcase3");
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, "a.txt"), "Alpha\nbeta\n");
			const result = await nativeSearch("alpha", dir, 20, true);
			assert.strictEqual(result.ok, true);
			assert.ok(
				result.matches.some((m) => m.includes("Alpha")),
				"should match Alpha case-insensitively",
			);
		});
	});

	describe("discoveryImpl dispatch", () => {
		it("dispatches to the correct action", async () => {
			const dir = join(TEST_DIR, "dispatch");
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, "a.txt"), "x");
			const result = await discoveryImpl({ action: "ls", path: dir }, getOptions());
			assert.strictEqual(result.ok, true);
			assert.ok(result.entries.includes("a.txt"));
		});

		it("returns an error for an unknown action", async () => {
			const result = await discoveryImpl({ action: "read", path: "/tmp/x" }, getOptions());
			assert.strictEqual(result.ok, false);
			assert.match(result.error, /Unknown action/);
		});
	});

	describe("discoveryImpl permission enforcement", () => {
		it("refuses when filesystem:read is not in permissions", async () => {
			const result = await discoveryImpl(
				{ action: "ls", path: TEST_DIR },
				{ ...getOptions(), permissions: ["filesystem:write"] },
			);
			assert.strictEqual(result.ok, false);
			assert.match(result.error, /filesystem:read/);
		});

		it("succeeds when filesystem:read is in permissions", async () => {
			const result = await discoveryImpl(
				{ action: "ls", path: TEST_DIR },
				{ ...getOptions(), permissions: ["filesystem:read"] },
			);
			assert.strictEqual(result.ok, true);
		});

		it("succeeds when permissions is empty (no restriction)", async () => {
			const result = await discoveryImpl(
				{ action: "ls", path: TEST_DIR },
				{ ...getOptions(), permissions: [] },
			);
			assert.strictEqual(result.ok, true);
		});

		it("succeeds when permissions is absent (no restriction)", async () => {
			const result = await discoveryImpl(
				{ action: "ls", path: TEST_DIR },
				getOptions(),
			);
			assert.strictEqual(result.ok, true);
		});
	});
});
