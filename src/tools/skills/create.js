/**
 * Skill creation implementation — creates a spec-compliant skill directory
 * with SKILL.md.
 * @module tools/skills/create
 */

import { z } from "zod";
import { dump } from "js-yaml";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
	validateSkillName,
	validateSkillDescription,
	validateOptionalFields,
} from "../../skills/validator.js";
import { ensureSkillsDir } from "../../skills/registry.js";
import { PermissionSchema } from "../../skills/types.js";
import { loadConfig } from "../../config/loader.js";
import { cwd } from "./state.js";

/**
 * Core logic for creating a spec-compliant skill directory with SKILL.md.
 * Validates metadata against Agent Skills spec, creates directory structure,
 * writes SKILL.md with YAML frontmatter, optionally scaffolds scripts/.
 * @param {object} input - The action input
 * @param {object} [options] - Runtime options
 * @returns {Promise<{ success: boolean, name: string, paths: string[], registered: boolean, errors?: string[], warnings?: string[] }>}
 */
export async function createSkillImpl(input, options = {}) {
	const config = loadConfig();
	const { name, description, permissions, license, compatibility, metadata, scaffoldScripts } =
		input;
	const skillsDir = options.skillsDir || config.skillsDir || "skills/";
	const registry = options.registry || config.registry;
	const cwdParam = options.cwd || cwd;

	// Validate name against spec constraints
	const nameResult = validateSkillName(name);
	if (!nameResult.valid) {
		return { success: false, name, paths: [], registered: false, errors: nameResult.warnings };
	}

	// Skip if skill already registered
	if (registry && typeof registry.has === "function" && registry.has(name)) {
		return {
			success: false,
			name,
			paths: [],
			registered: false,
			errors: [`Skill "${name}" already exists in the registry`],
		};
	}

	// Validate description (fatal if missing/empty/too long)
	const descResult = validateSkillDescription(description);
	if (descResult.skip) {
		return { success: false, name, paths: [], registered: false, errors: descResult.warnings };
	}

	// Validate permissions if provided
	const warnings = [...nameResult.warnings, ...descResult.warnings];
	if (permissions && permissions.length > 0) {
		for (const perm of permissions) {
			const parseResult = PermissionSchema.safeParse(perm);
			if (!parseResult.success) {
				return {
					success: false,
					name,
					paths: [],
					registered: false,
					errors: [
						`Invalid permission "${perm}": must be one of filesystem:read, filesystem:write, filesystem:exec, network:outbound, process:spawn, env:read`,
					],
				};
			}
		}
	}

	// Validate optional fields against spec constraints
	const optionalWarnings = validateOptionalFields({
		compatibility,
		metadata: metadata || undefined,
	});
	if (optionalWarnings.length > 0) {
		warnings.push(...optionalWarnings);
	}

	// Build metadata object following Agent Skills spec
	const skillMetadata = {
		name,
		description,
	};

	if (license !== undefined) {
		skillMetadata.license = license;
	}

	if (compatibility !== undefined) {
		skillMetadata.compatibility = compatibility;
	}

	if (metadata && Object.keys(metadata).length > 0) {
		skillMetadata.metadata = metadata;
	}

	if (permissions && permissions.length > 0) {
		skillMetadata.permission = permissions;
	}

	// Create the skill directory
	const skillPath = join(cwdParam, skillsDir, name);
	const skillMdPath = join(skillPath, "SKILL.md");
	let createdPaths = [skillPath, skillMdPath];

	try {
		await ensureSkillsDir(skillsDir, cwdParam);
		await mkdir(skillPath, { recursive: true });
	} catch (err) {
		return {
			success: false,
			name,
			paths: [],
			registered: false,
			errors: [`Failed to create skill directory: ${err.message}`],
		};
	}

	// Generate YAML frontmatter
	const frontmatter = { name: skillMetadata.name, description: skillMetadata.description };
	if (skillMetadata.license) frontmatter.license = skillMetadata.license;
	if (skillMetadata.compatibility) frontmatter.compatibility = skillMetadata.compatibility;
	if (skillMetadata.metadata) frontmatter.metadata = skillMetadata.metadata;

	const frontmatterYaml = dump(frontmatter, {
		indentRows: 2,
		stringType: "double",
		forceQuotes: false,
		noRefs: true,
	});

	const skillMdContent = `---\n${frontmatterYaml}---\n`;

	try {
		await writeFile(skillMdPath, skillMdContent, "utf-8");
	} catch (err) {
		return {
			success: false,
			name,
			paths: createdPaths,
			registered: false,
			errors: [`Failed to write SKILL.md: ${err.message}`],
		};
	}

	// Scaffolding
	if (scaffoldScripts) {
		const scriptsDir = join(skillPath, "scripts");
		createdPaths.push(scriptsDir);

		try {
			await mkdir(scriptsDir, { recursive: true });
			const readmePath = join(scriptsDir, "README.md");
			await writeFile(
				readmePath,
				"# Scripts\n\nPlace executable scripts here. Supported languages depend on the agent implementation.\n\nThe harness detects interpreters via file extension:\n- `.py` — Python 3\n- `.sh`, `.bash` — Bash\n- `.js`, `.mjs` — Node.js\n- `.rb` — Ruby\n- `.ts` — Node.js with tsx\n\nScripts can reference other files in the skill using relative paths from the skill root.\n",
				"utf-8",
			);
		} catch (err) {
			// Non-fatal — skill still created
			warnings.push(`Failed to scaffold scripts: ${err.message}`);
		}
	}

	// Register with registry if available
	let registered = false;
	if (registry && typeof registry.register === "function") {
		const regResult = registry.register(name, {
			...skillMetadata,
			_path: skillMdPath,
			_directory: skillPath,
		});
		registered = regResult.valid;
		if (registered) {
			warnings.push("Skill registered with the registry");
		} else {
			warnings.push(...(regResult.warnings || []));
		}
	}

	return {
		success: true,
		name,
		paths: createdPaths,
		registered,
		warnings: warnings.length > 0 ? warnings : undefined,
	};
}

/**
 * Zod schema for the create action.
 */
export const createSkillSchema = z.object({
	name: z
		.string()
		.min(1)
		.max(64)
		.describe("Skill name (lowercase alphanumeric + hyphens, 1-64 characters)"),
	description: z
		.string()
		.min(1)
		.max(1024)
		.describe("What the skill does and when to use it (1-1024 characters)"),
	permissions: z
		.array(PermissionSchema)
		.optional()
		.describe(
			"Permission scopes for sandbox execution: filesystem:read, filesystem:write, filesystem:exec, network:outbound, process:spawn, env:read",
		),
	license: z.string().optional().describe("Open-source license for the skill (e.g., Apache-2.0)"),
	compatibility: z
		.string()
		.max(500)
		.optional()
		.describe(
			"Environment requirements (intended product, system packages, network access). Max 500 characters.",
		),
	metadata: z
		.record(z.string())
		.optional()
		.describe("Arbitrary key-value metadata (string to string map)"),
	scaffoldScripts: z
		.boolean()
		.optional()
		.default(false)
		.describe("Create a scripts/ directory with a README.md placeholder"),
});
