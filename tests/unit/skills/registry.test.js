import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { chdir } from "node:process";
import { join } from "node:path";
import { SkillRegistry } from "../../../src/skills/registry.js";

let testDir;
let originalCwd;

function setup() {
	originalCwd = process.cwd();
	testDir = join(tmpdir(), "madz-registry-test-" + Date.now());
	mkdirSync(testDir, { recursive: true });
	chdir(testDir);
}

function cleanup() {
	if (testDir) {
		rmSync(testDir, { recursive: true, force: true });
	}
	if (originalCwd) {
		chdir(originalCwd);
	}
}

describe("SkillRegistry.discover name drift", () => {
	beforeEach(setup);
	afterEach(cleanup);

	it("uses the directory name as the canonical identifier when frontmatter name matches", async () => {
		const skillDir = join(testDir, "my-skill");
		mkdirSync(skillDir, { recursive: true });
		writeFileSync(
			join(skillDir, "SKILL.md"),
			"---\nname: my-skill\ndescription: A test skill\n---\n\nBody",
		);

		const registry = new SkillRegistry();
		const results = await registry.discover([testDir]);

		assert.strictEqual(results.length, 1);
		assert.strictEqual(results[0].name, "my-skill");
		assert.strictEqual(registry.get("my-skill").name, "my-skill");
		assert.strictEqual(registry.get("my-skill").metadata.name, "my-skill");
		assert.strictEqual(registry.list()[0], "my-skill");
		// No drift warning when names match
		assert.ok(!results[0].warnings.some((w) => w.includes("does not match")));
	});

	it("uses the directory name as the canonical identifier when frontmatter name drifts", async () => {
		const skillDir = join(testDir, "dir-name");
		mkdirSync(skillDir, { recursive: true });
		writeFileSync(
			join(skillDir, "SKILL.md"),
			"---\nname: frontmatter-name\ndescription: A test skill\n---\n\nBody",
		);

		const registry = new SkillRegistry();
		const results = await registry.discover([testDir]);

		assert.strictEqual(results.length, 1);
		// The canonical identifier is the directory name, not the frontmatter name
		assert.strictEqual(results[0].name, "dir-name");
		assert.strictEqual(registry.get("dir-name").name, "dir-name");
		assert.strictEqual(registry.get("dir-name").metadata.name, "frontmatter-name");
		assert.strictEqual(registry.list()[0], "dir-name");
		// The frontmatter name is not used as the registry key
		assert.strictEqual(registry.get("frontmatter-name"), null);
	});

	it("emits exactly one warning when the frontmatter name drifts from the directory name", async () => {
		const skillDir = join(testDir, "dir-name");
		mkdirSync(skillDir, { recursive: true });
		writeFileSync(
			join(skillDir, "SKILL.md"),
			"---\nname: frontmatter-name\ndescription: A test skill\n---\n\nBody",
		);

		const registry = new SkillRegistry();
		const results = await registry.discover([testDir]);

		assert.strictEqual(results.length, 1);
		const drift = (w) => w.includes("frontmatter-name") && w.includes("dir-name");
		assert.strictEqual(results[0].warnings.filter(drift).length, 1);
		assert.strictEqual(registry.get("dir-name").warnings.filter(drift).length, 1);
	});

	it("does not emit a drift warning when frontmatter name matches the directory name", async () => {
		const skillDir = join(testDir, "matching-skill");
		mkdirSync(skillDir, { recursive: true });
		writeFileSync(
			join(skillDir, "SKILL.md"),
			"---\nname: matching-skill\ndescription: A test skill\n---\n\nBody",
		);

		const registry = new SkillRegistry();
		const results = await registry.discover([testDir]);

		assert.strictEqual(results.length, 1);
		assert.ok(!results[0].warnings.some((w) => w.includes("does not match")));
	});

	it("surfaces the canonical directory name in the catalog", async () => {
		const skillDir = join(testDir, "catalog-name");
		mkdirSync(skillDir, { recursive: true });
		writeFileSync(
			join(skillDir, "SKILL.md"),
			"---\nname: frontmatter-name\ndescription: A test skill\n---\n\nBody",
		);

		const registry = new SkillRegistry();
		await registry.discover([testDir]);
		const catalog = registry.getCatalog();

		assert.strictEqual(catalog.length, 1);
		assert.strictEqual(catalog[0].name, "catalog-name");
	});
});

describe("SkillRegistry include_tools", () => {
	beforeEach(setup);
	afterEach(cleanup);

	it("exposes include_tools parsed from frontmatter on the registered skill", async () => {
		const skillDir = join(testDir, "tool-skill");
		mkdirSync(skillDir, { recursive: true });
		writeFileSync(
			join(skillDir, "SKILL.md"),
			"---\nname: tool-skill\ndescription: A skill that declares tools\nmetadata:\n  include_tools: create_customer_request list_customer_requests\n---\n\nBody",
		);

		const registry = new SkillRegistry();
		await registry.discover([testDir]);
		const skill = registry.get("tool-skill");
		assert.deepStrictEqual(skill.includeTools, [
			"create_customer_request",
			"list_customer_requests",
		]);
	});

	it("exposes an empty includeTools array when no tools are declared", async () => {
		const skillDir = join(testDir, "plain-skill");
		mkdirSync(skillDir, { recursive: true });
		writeFileSync(
			join(skillDir, "SKILL.md"),
			"---\nname: plain-skill\ndescription: A plain skill\n---\n\nBody",
		);

		const registry = new SkillRegistry();
		await registry.discover([testDir]);
		const skill = registry.get("plain-skill");
		assert.deepStrictEqual(skill.includeTools, []);
	});
});
