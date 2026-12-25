import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { mkdirSync, writeFileSync, rmSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const testDir = "memory/__test_skill_report_accuracy__";
const fullTestDir = join(process.cwd(), testDir);

function setup() {
	mkdirSync(fullTestDir, { recursive: true });
}

function teardown() {
	try {
		rmSync(fullTestDir, { recursive: true, force: true });
	} catch {
		// ignore cleanup errors
	}
}

function clearTestDir() {
	try {
		rmSync(fullTestDir, { recursive: true, force: true });
	} catch {
		// ignore cleanup errors
	}
}

// A completion report is a claim requiring evidence. This helper verifies each
// claimed artifact exists and is non-empty before the report is emitted.
function verifyArtifacts(artifacts) {
	const failures = [];
	for (const artifact of artifacts) {
		if (!existsSync(artifact.path)) {
			failures.push(`missing: ${artifact.name}`);
			continue;
		}
		const content = readFileSync(artifact.path, "utf8");
		if (content.trim().length === 0) {
			failures.push(`empty: ${artifact.name}`);
		}
	}
	return failures;
}

describe("skill report accuracy", () => {
	beforeEach(() => {
		clearTestDir();
		setup();
	});
	afterEach(teardown);

	it("passes when every claimed artifact exists and is non-empty", () => {
		const issuePath = join(fullTestDir, "issue.md");
		const prPath = join(fullTestDir, "pr.md");
		writeFileSync(issuePath, "# Issue body\n\n## Summary\n\nSome content.");
		writeFileSync(prPath, "# PR\n\n## Description\n\nSome content.");

		const failures = verifyArtifacts([
			{ name: "issue", path: issuePath },
			{ name: "pr", path: prPath },
		]);

		assert.deepStrictEqual(failures, []);
	});

	it("fails when a claimed artifact is missing", () => {
		const issuePath = join(fullTestDir, "issue.md");
		const prPath = join(fullTestDir, "pr.md");
		writeFileSync(issuePath, "# Issue body\n\n## Summary\n\nSome content.");

		const failures = verifyArtifacts([
			{ name: "issue", path: issuePath },
			{ name: "pr", path: prPath },
		]);

		assert.ok(failures.includes("missing: pr"));
	});

	it("fails when a claimed artifact exists but is empty", () => {
		const issuePath = join(fullTestDir, "issue.md");
		const prPath = join(fullTestDir, "pr.md");
		writeFileSync(issuePath, "# Issue body\n\n## Summary\n\nSome content.");
		writeFileSync(prPath, "");

		const failures = verifyArtifacts([
			{ name: "issue", path: issuePath },
			{ name: "pr", path: prPath },
		]);

		assert.ok(failures.includes("empty: pr"));
	});

	it("fails when multiple claimed artifacts are missing or empty", () => {
		const issuePath = join(fullTestDir, "issue.md");
		const prPath = join(fullTestDir, "pr.md");
		writeFileSync(issuePath, "");

		const failures = verifyArtifacts([
			{ name: "issue", path: issuePath },
			{ name: "pr", path: prPath },
		]);

		assert.ok(failures.includes("empty: issue"));
		assert.ok(failures.includes("missing: pr"));
	});
});
