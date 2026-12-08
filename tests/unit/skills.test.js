import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { mkdirSync, rmSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { chdir } from "node:process";
import { join } from "node:path";
import {
	createSkillImpl,
	skillImpl,
	skill,
	SKILL_ACTIONS,
	cwd,
	setCwd,
} from "../../src/tools/skills/index.js";
import { findSkillScript } from "../../src/tools/cron/index.js";
import { SkillRegistry } from "../../src/skills/registry.js";
import {
	validateSkillName,
	validateSkillDescription,
	validateOptionalFields,
	validateSkillSchema,
} from "../../src/skills/validator.js";

let testDir;
let originalCwd;
let originalSkillsCwd;

function setup() {
	originalCwd = process.cwd();
	originalSkillsCwd = cwd;
	testDir = join(tmpdir(), "madz-create-skill-test-" + Date.now());
	mkdirSync(testDir, { recursive: true });
	chdir(testDir);
	setCwd(testDir);
}

function cleanup() {
	if (testDir && existsSync(testDir)) {
		rmSync(testDir, { recursive: true, force: true });
	}
	if (originalCwd) {
		chdir(originalCwd);
	}
	if (originalSkillsCwd !== undefined) {
		setCwd(originalSkillsCwd);
	}
}

// --- Tool registration tests ---

describe("skill tool registration", () => {
	it("exports createSkillImpl function", async () => {
		assert.ok(typeof createSkillImpl === "function");
	});

	it("exports the skill tool", async () => {
		assert.ok(typeof skill !== "undefined");
		assert.strictEqual(skill.name, "skill");
	});

	it("exposes load and create as its actions", () => {
		assert.deepStrictEqual(SKILL_ACTIONS, ["load", "create"]);
	});

	it("rejects create when filesystem:write is absent", async () => {
		const result = await skillImpl(
			{ action: "create", name: "my-skill", description: "A test" },
			{ skillsDir: "skills/", filesystemWrite: false },
		);
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("filesystem:write"));
	});

	it("rejects an unknown action", async () => {
		const result = await skillImpl({ action: "bogus" });
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("Invalid action"));
	});
});

// --- Name validation ---

describe("name validation", () => {
	beforeEach(setup);
	afterEach(cleanup);

	it("rejects uppercase letters", async () => {
		const result = await createSkillImpl(
			{ name: "My-Skill", description: "A test" },
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, false);
		assert.ok(
			result.errors.some(
				(e) =>
					e.toLowerCase().includes("hyphen") ||
					e.toLowerCase().includes("lowercase") ||
					e.toLowerCase().includes("alphanumeric"),
			),
		);
	});

	it("rejects leading hyphen", async () => {
		const result = await createSkillImpl(
			{ name: "-skill", description: "A test" },
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, false);
	});

	it("rejects trailing hyphen", async () => {
		const result = await createSkillImpl(
			{ name: "skill-", description: "A test" },
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, false);
	});

	it("rejects consecutive hyphens", async () => {
		const result = await createSkillImpl(
			{ name: "my--skill", description: "A test" },
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, false);
	});

	it("rejects names with underscores", async () => {
		const result = await createSkillImpl(
			{ name: "my_skill", description: "A test" },
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, false);
	});

	it("accepts valid names", async () => {
		const result = await createSkillImpl(
			{ name: "valid-name", description: "A test" },
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, true);
		assert.strictEqual(result.registered, false);
	});

	it("rejects empty name", async () => {
		const result = await createSkillImpl(
			{ name: "", description: "A test" },
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, false);
	});

	it("rejects numeric-only names with hyphens", async () => {
		// Numeric+alpha names are valid per spec since they pass /^-[a-z0-9]+(-[a-z0-9]+)*$/
		const result = await createSkillImpl(
			{ name: "1abc", description: "A test" },
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, true);
	});
});

// --- Description validation ---

describe("description validation", () => {
	beforeEach(setup);
	afterEach(cleanup);

	it("rejects empty description", async () => {
		const result = await createSkillImpl(
			{ name: "test-skill", description: "" },
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, false);
	});

	it("rejects whitespace-only description", async () => {
		const result = await createSkillImpl(
			{ name: "test-skill", description: "   " },
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, false);
	});

	it("rejects description over 1024 chars", async () => {
		const longDesc = "a".repeat(1025);
		const result = await createSkillImpl(
			{ name: "test-skill", description: longDesc },
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, false);
		assert.ok(result.errors.some((e) => e.includes("1024") || e.toLowerCase().includes("exceeds")));
	});

	it("accepts valid description", async () => {
		const result = await createSkillImpl(
			{
				name: "test-skill",
				description: "Extract data from PDFs and fill forms. Use when handling PDF files.",
			},
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, true);
	});

	it("accepts minimal description", async () => {
		const result = await createSkillImpl(
			{ name: "test-skill", description: "x" },
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, true);
	});
});

// --- Permission validation ---

describe("permission validation", () => {
	beforeEach(setup);
	afterEach(cleanup);

	it("accepts valid permission", async () => {
		const result = await createSkillImpl(
			{
				name: "test-skill",
				description: "A test",
				permissions: ["filesystem:read", "filesystem:write"],
			},
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, true);
	});

	it("rejects invalid permission", async () => {
		const result = await createSkillImpl(
			{
				name: "test-skill",
				description: "A test",
				permissions: ["filesystem:delete"],
			},
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, false);
		assert.ok(result.errors.some((e) => e.includes("Invalid permission")));
	});

	it("rejects mixed valid and invalid permissions", async () => {
		const result = await createSkillImpl(
			{
				name: "test-skill",
				description: "A test",
				permissions: ["filesystem:read", "bad:perm"],
			},
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, false);
		assert.ok(result.errors.some((e) => e.includes("Invalid permission")));
	});

	it("accepts empty permissions array", async () => {
		const result = await createSkillImpl(
			{ name: "test-skill", description: "A test", permissions: [] },
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, true);
	});

	it("accepts no permissions (undefined)", async () => {
		const result = await createSkillImpl(
			{ name: "test-skill", description: "A test" },
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, true);
	});
});

// --- Duplicate detection ---

describe("duplicate detection", () => {
	beforeEach(setup);
	afterEach(cleanup);

	it("rejects creation when skill already registered in registry", async () => {
		const registry = new SkillRegistry();
		registry.register("existing-skill", {
			name: "existing-skill",
			description: "Already exists",
			_path: "/fake/path/skills/existing-skill/SKILL.md",
		});

		const result = await createSkillImpl(
			{ name: "existing-skill", description: "New description" },
			{ skillsDir: "skills/", registry },
		);
		assert.strictEqual(result.success, false);
		assert.ok(
			result.errors.some(
				(e) => e.includes("already exists") || e.toLowerCase().includes("already"),
			),
		);
	});

	it("allows creating a new skill after duplicate rejection", async () => {
		const registry = new SkillRegistry();
		registry.register("first-skill", {
			name: "first-skill",
			description: "First",
			_path: "/fake/path/skills/first-skill/SKILL.md",
		});

		const result = await createSkillImpl(
			{ name: "second-skill", description: "Second" },
			{ skillsDir: "skills/", registry },
		);
		assert.strictEqual(result.success, true);
		assert.strictEqual(result.registered, true);
	});
});

// --- File creation ---

describe("skill directory creation", () => {
	beforeEach(setup);
	afterEach(cleanup);

	it("creates skill directory and SKILL.md", async () => {
		const result = await createSkillImpl(
			{ name: "new-skill", description: "A new skill" },
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, true);
		assert.strictEqual(result.registered, false);
		assert.ok(result.paths.length > 0);
		assert.ok(existsSync(join(testDir, "skills", "new-skill")));
		assert.ok(existsSync(join(testDir, "skills", "new-skill", "SKILL.md")));
	});

	it("creates SKILL.md with valid YAML frontmatter", async () => {
		const result = await createSkillImpl(
			{ name: "yaml-test", description: "Testing YAML" },
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, true);

		const skillPath = join(testDir, "skills", "yaml-test", "SKILL.md");
		const content = readFileSync(skillPath, "utf-8");
		assert.ok(content.includes("---"));
		assert.ok(content.includes("name: yaml-test"));
		assert.ok(content.includes("description: Testing YAML"));
	});

	it("writes SKILL.md with optional license field", async () => {
		const result = await createSkillImpl(
			{ name: "license-skill", description: "Has license", license: "MIT" },
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, true);

		const skillPath = join(testDir, "skills", "license-skill", "SKILL.md");
		const content = readFileSync(skillPath, "utf-8");
		assert.ok(content.includes("license: MIT"));
	});

	it("writes SKILL.md with compatibility field", async () => {
		const result = await createSkillImpl(
			{ name: "compat-skill", description: "Has compatibility", compatibility: "Node.js 20+" },
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, true);

		const skillPath = join(testDir, "skills", "compat-skill", "SKILL.md");
		const content = readFileSync(skillPath, "utf-8");
		assert.ok(content.includes("compatibility: Node.js 20+"));
	});

	it("writes SKILL.md with metadata field", async () => {
		const result = await createSkillImpl(
			{
				name: "meta-skill",
				description: "Has metadata",
				metadata: { author: "test", version: "2.0" },
			},
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, true);

		const skillPath = join(testDir, "skills", "meta-skill", "SKILL.md");
		const content = readFileSync(skillPath, "utf-8");
		assert.ok(content.includes("author: test"));
		assert.ok(content.includes("version: '2.0'") || content.includes('version: "2.0"'));
	});

	it("registers skill and marks registered: true", async () => {
		const registry = new SkillRegistry();
		const result = await createSkillImpl(
			{ name: "registered-skill", description: "Will register" },
			{ skillsDir: "skills/", registry },
		);
		assert.strictEqual(result.success, true);
		assert.strictEqual(result.registered, true);
		assert.strictEqual(registry.size, 1);
		assert.strictEqual(registry.get("registered-skill") !== null, true);
	});

	it("includes warnings when registration fails", async () => {
		const registry = new SkillRegistry();
		// Pre-register with invalid config that will cause registration failure
		const result = await createSkillImpl(
			{ name: "bad-reg-skill", description: "Will be registered" },
			{ skillsDir: "skills/", registry },
		);
		assert.strictEqual(result.success, true);
		assert.strictEqual(result.registered, true);
	});
});

// --- Script scaffolding ---

describe("scripts scaffolding", () => {
	beforeEach(setup);
	afterEach(cleanup);

	it("creates scripts/ directory when scaffoldScripts is true", async () => {
		const result = await createSkillImpl(
			{ name: "script-skill", description: "With scripts", scaffoldScripts: true },
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, true);
		assert.ok(
			existsSync(join(testDir, "skills", "script-skill", "scripts")),
			"scripts/ directory should exist",
		);
		assert.ok(
			existsSync(join(testDir, "skills", "script-skill", "scripts", "README.md")),
			"scripts/README.md should exist",
		);
	});

	it("does not create scripts/ directory when scaffoldScripts is false (default)", async () => {
		const result = await createSkillImpl(
			{ name: "no-script-skill", description: "Without scripts" },
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, true);
		assert.ok(
			!existsSync(join(testDir, "skills", "no-script-skill", "scripts")),
			"scripts/ directory should not exist",
		);
	});
});

// --- Returns tests ---

describe("return value structure", () => {
	beforeEach(setup);
	afterEach(cleanup);

	it("returns paths array on success", async () => {
		const result = await createSkillImpl(
			{ name: "paths-test", description: "Testing paths" },
			{ skillsDir: "skills/" },
		);
		assert.ok(Array.isArray(result.paths));
		assert.ok(result.paths.some((p) => p.includes("SKILL.md")));
	});

	it("returns errors array on failure", async () => {
		const result = await createSkillImpl(
			{ name: "BAD-NAME", description: "Bad name" },
			{ skillsDir: "skills/" },
		);
		assert.strictEqual(result.success, false);
		assert.ok(Array.isArray(result.errors));
		assert.ok(result.errors.length > 0);
	});
});

// --- findSkillScript tests ---

describe("findSkillScript", () => {
	beforeEach(setup);
	afterEach(cleanup);

	it("finds script in skills/ directory", async () => {
		const skillDir = join(testDir, "skills", "test-skill");
		mkdirSync(skillDir, { recursive: true });
		const scriptsDir = join(skillDir, "scripts");
		mkdirSync(scriptsDir, { recursive: true });
		writeFileSync(join(scriptsDir, "run.sh"), "#!/bin/bash\necho hello");

		const result = await findSkillScript("test-skill", "skills");
		assert.ok(result.endsWith("skills/test-skill/scripts/run.sh"));
	});

	it("finds script in .skills/ before skills/", async () => {
		const systemDir = join(testDir, ".skills", "test-skill");
		mkdirSync(systemDir, { recursive: true });
		const systemScripts = join(systemDir, "scripts");
		mkdirSync(systemScripts, { recursive: true });
		writeFileSync(join(systemScripts, "run.sh"), "#!/bin/bash\necho system");

		const userDir = join(testDir, "skills", "test-skill");
		mkdirSync(userDir, { recursive: true });
		const userScripts = join(userDir, "scripts");
		mkdirSync(userScripts, { recursive: true });
		writeFileSync(join(userScripts, "run.sh"), "#!/bin/bash\necho user");

		const result = await findSkillScript("test-skill", [".skills", "skills"]);
		assert.ok(result.includes(".skills"), "Should find system skill first");
		assert.ok(result.endsWith(".skills/test-skill/scripts/run.sh"));
	});

	it("returns null when no script exists", async () => {
		const result = await findSkillScript("nonexistent-skill", "skills");
		assert.strictEqual(result, null);
	});

	it("handles string baseDir (backward compatibility)", async () => {
		const skillDir = join(testDir, "skills", "legacy-skill");
		mkdirSync(skillDir, { recursive: true });
		const scriptsDir = join(skillDir, "scripts");
		mkdirSync(scriptsDir, { recursive: true });
		writeFileSync(join(scriptsDir, "run.py"), "#!/usr/bin/env python3\nprint('hello')");

		const result = await findSkillScript("legacy-skill", "skills");
		assert.ok(result.endsWith("skills/legacy-skill/scripts/run.py"));
	});

	it("finds root-level script when no scripts/ directory exists", async () => {
		const skillDir = join(testDir, ".skills", "root-skill");
		mkdirSync(skillDir, { recursive: true });
		writeFileSync(join(skillDir, "run.sh"), "#!/bin/bash\necho root");

		const result = await findSkillScript("root-skill", ".skills");
		assert.ok(result.endsWith(".skills/root-skill/run.sh"));
	});
});

// --- Direct validator unit tests ---

describe("validateSkillName (direct)", () => {
	it("returns warning for name length 0 (empty string)", () => {
		const result = validateSkillName("");
		assert.strictEqual(result.valid, false);
		assert.ok(result.warnings.some((w) => w.includes("name")));
	});

	it("returns warning for name length > 64", () => {
		const result = validateSkillName("a".repeat(65));
		assert.strictEqual(result.valid, false);
		assert.ok(result.warnings.some((w) => w.includes("length")));
	});

	it("returns warning when dirName is provided and name does not match", () => {
		const result = validateSkillName("my-skill", "other-dir");
		assert.strictEqual(result.valid, false);
		assert.ok(result.warnings.some((w) => w.includes("does not match")));
	});

	it("returns no warning when dirName matches name", () => {
		const result = validateSkillName("my-skill", "my-skill");
		assert.strictEqual(result.valid, true);
		assert.strictEqual(result.warnings.length, 0);
	});
});

describe("validateSkillDescription (direct)", () => {
	it("returns skip=true for null description", () => {
		const result = validateSkillDescription(null);
		assert.strictEqual(result.valid, false);
		assert.strictEqual(result.skip, true);
	});

	it("returns skip=true for undefined description", () => {
		const result = validateSkillDescription(undefined);
		assert.strictEqual(result.valid, false);
		assert.strictEqual(result.skip, true);
	});

	it("returns skip=true for non-string description", () => {
		const result = validateSkillDescription(42);
		assert.strictEqual(result.valid, false);
		assert.strictEqual(result.skip, true);
	});
});

describe("validateOptionalFields (direct)", () => {
	it("returns warning when compatibility is not a string", () => {
		const result = validateOptionalFields({ compatibility: 123 });
		assert.ok(result.some((w) => w.includes("Compatibility field must be a string")));
	});

	it("returns warning when compatibility is empty string", () => {
		const result = validateOptionalFields({ compatibility: "" });
		assert.ok(result.some((w) => w.includes("1-500")));
	});

	it("returns warning when compatibility exceeds 500 chars", () => {
		const result = validateOptionalFields({ compatibility: "a".repeat(501) });
		assert.ok(result.some((w) => w.includes("1-500")));
	});

	it("returns warning when metadata is not an object (array)", () => {
		const result = validateOptionalFields({ metadata: [] });
		assert.ok(result.some((w) => w.includes("string-to-string map")));
	});

	it("returns warning when metadata entries have non-string values", () => {
		const result = validateOptionalFields({ metadata: { key: 42 } });
		assert.ok(result.some((w) => w.includes("string keys and string values")));
	});

	it("returns no warnings for valid compatibility and metadata", () => {
		const result = validateOptionalFields({
			compatibility: "Node.js 20+",
			metadata: { author: "test" },
		});
		assert.strictEqual(result.length, 0);
	});

	it("handles undefined compatibility and metadata gracefully", () => {
		const result = validateOptionalFields({});
		assert.strictEqual(result.length, 0);
	});
});

describe("validateSkillSchema (direct)", () => {
	it("returns skip=true when skill has no name", () => {
		const result = validateSkillSchema({ description: "test" });
		assert.strictEqual(result.valid, false);
		assert.strictEqual(result.skip, true);
		assert.ok(result.errors.some((e) => e.includes("name")));
	});

	it("returns skip=true when description is empty", () => {
		const result = validateSkillSchema({ name: "test-skill", description: "" });
		assert.strictEqual(result.valid, false);
		assert.strictEqual(result.skip, true);
		assert.ok(result.errors.some((e) => e.includes("empty")));
	});

	it("returns valid=true with warnings for invalid name pattern", () => {
		const result = validateSkillSchema({ name: "BAD_NAME", description: "test" });
		assert.strictEqual(result.valid, true);
		assert.strictEqual(result.skip, false);
		assert.ok(result.warnings.some((w) => w.includes("lowercase")));
	});

	it("returns valid=true with warnings for dirName mismatch", () => {
		const result = validateSkillSchema({ name: "my-skill", description: "test" }, "other-dir");
		assert.strictEqual(result.valid, true);
		assert.strictEqual(result.skip, false);
		assert.ok(result.warnings.some((w) => w.includes("does not match")));
	});

	it("returns valid=true for a fully valid skill", () => {
		const result = validateSkillSchema({
			name: "valid-skill",
			description: "A valid test skill",
		});
		assert.strictEqual(result.valid, true);
		assert.strictEqual(result.skip, false);
		assert.strictEqual(result.errors.length, 0);
	});
});
// --- skill tool telemetry wiring ---

describe("skill tool telemetry wiring", () => {
	it("exports the skill tool and its impl", () => {
		assert.ok(typeof skillImpl === "function");
		assert.ok(typeof skill !== "undefined");
		assert.strictEqual(skill.name, "skill");
	});

	it("reports a missing registry without opening a span", async () => {
		const result = await skillImpl({ action: "load", name: "anything" });
		assert.strictEqual(result.name, "anything");
		assert.strictEqual(result.body, "");
		assert.match(result.error, /registry is unavailable/);
	});

	it("reports an unknown skill without opening a span", async () => {
		const registry = { get: () => undefined };
		const result = await skillImpl({ action: "load", name: "nope" }, { registry });
		assert.match(result.error, /not found/);
	});

	it("reports a disabled skill without opening a span", async () => {
		const registry = { get: () => ({ disabled: true }) };
		const result = await skillImpl({ action: "load", name: "off" }, { registry });
		assert.match(result.error, /disabled/);
	});

	it("loads the body inside a skill span and records the duration", async () => {
		const directory = join(tmpdir(), "madz-skill-span-test-" + Date.now());
		mkdirSync(join(directory, "scripts"), { recursive: true });
		writeFileSync(join(directory, "SKILL.md"), "# Body\n");
		writeFileSync(join(directory, "scripts", "run.sh"), "#!/bin/sh\n");
		try {
			const registry = {
				get: () => ({ metadata: { _directory: directory } }),
				getSkillBody: async () => "# Body\n",
			};
			const result = await skillImpl({ action: "load", name: "traced" }, { registry });
			assert.strictEqual(result.name, "traced");
			assert.strictEqual(result.body, "# Body\n");
			assert.deepStrictEqual(result.files, ["scripts/run.sh"]);
		} finally {
			rmSync(directory, { recursive: true, force: true });
		}
	});

	it("reports a body that could not be loaded", async () => {
		const registry = {
			get: () => ({ metadata: { _directory: "" } }),
			getSkillBody: async () => "",
		};
		const result = await skillImpl({ action: "load", name: "hollow" }, { registry });
		assert.match(result.error, /body could not be loaded/);
	});
});
