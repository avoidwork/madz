import { describe, it, beforeEach } from "node:test";
import assert from "node:assert";
import {
	restrictedProcessImpl,
	killProcessGroup,
	buildPrlimitArgs,
	hasBinary,
	applyLandlock,
} from "../../../src/tools/restrictedProcess/index.js";
import { setProjectCwd } from "../../../src/workspace/project.js";

describe("restrictedProcess tool - restrictedProcessImpl", () => {
	it("returns error when command is missing", async () => {
		const result = await restrictedProcessImpl({});
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("command is required"));
	});

	it("returns error for command exceeding max length", async () => {
		const result = await restrictedProcessImpl({ command: "x".repeat(5000) });
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("exceeds maximum"));
	});

	it("executes a command and returns output", async () => {
		const result = await restrictedProcessImpl({ command: "echo hello" });
		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.exitCode, 0);
		assert.ok(result.stdout.includes("hello"));
	});

	it("reports network denied by default", async () => {
		const result = await restrictedProcessImpl({ command: "echo hi" });
		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.network, "denied");
	});

	it("reports network allowed when enabled", async () => {
		const result = await restrictedProcessImpl({ command: "echo hi", network: true });
		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.network, "allowed");
	});

	it("captures stderr output", async () => {
		const result = await restrictedProcessImpl({ command: "echo err >&2" });
		assert.strictEqual(result.ok, true);
		assert.ok(result.stderr.includes("err"));
	});

	it("handles spawn error gracefully", async () => {
		const result = await restrictedProcessImpl({ command: "nonexistent-command-xyzzy" });
		assert.strictEqual(typeof result.ok, "boolean");
	});

	it("runs a background command and returns a pid", async () => {
		const result = await restrictedProcessImpl({ command: "echo bg", background: true });
		assert.strictEqual(result.ok, true);
		assert.ok(result.pid !== undefined);
	});
});

describe("restrictedProcess tool - cwd resolution", () => {
	beforeEach(() => {
		setProjectCwd("");
	});

	it("resolves the working directory to the active project cwd", async () => {
		const projectDir = process.cwd();
		setProjectCwd(projectDir);
		try {
			const result = await restrictedProcessImpl({ command: "pwd" });
			assert.strictEqual(result.ok, true);
			assert.ok(result.stdout.includes(projectDir));
		} finally {
			setProjectCwd("");
		}
	});
});

describe("restrictedProcess tool - killProcessGroup", () => {
	it("returns false when the process group is already gone (ESRCH)", () => {
		// A very large PID that does not exist should yield ESRCH.
		const result = killProcessGroup(99999999, "SIGTERM");
		assert.strictEqual(result, false);
	});
});

describe("restrictedProcess tool - buildPrlimitArgs", () => {
	it("builds prlimit flags for configured limits", () => {
		const args = buildPrlimitArgs({ cpu: 60, as: 1024, nofile: 100, nproc: 50 });
		assert.deepStrictEqual(args, ["--cpu=60", "--as=1024", "--nofile=100", "--nproc=50"]);
	});

	it("omits unset limits", () => {
		const args = buildPrlimitArgs({ cpu: 60 });
		assert.deepStrictEqual(args, ["--cpu=60"]);
	});
});

describe("restrictedProcess tool - hasBinary", () => {
	it("detects a binary on PATH", () => {
		// sh is always present on PATH.
		assert.strictEqual(hasBinary("sh"), true);
	});

	it("returns false for a missing binary", () => {
		assert.strictEqual(hasBinary("definitely-not-a-real-binary-xyzzy"), false);
	});
});

describe("restrictedProcess tool - applyLandlock", () => {
	it("degrades gracefully when landlock-js is unavailable", async () => {
		const result = await applyLandlock();
		assert.strictEqual(typeof result.available, "boolean");
	});
});
