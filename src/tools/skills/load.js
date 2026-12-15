/**
 * Skill loading implementation — loads a skill's SKILL.md body and a sampled
 * inventory of its supporting files.
 * @module tools/skills/load
 */

import { z } from "zod";
import { readdir } from "node:fs/promises";
import { join, relative } from "node:path";
import { withSkillExecutionSpan } from "../../telemetry/skillInstrumenter.js";
import { createDurationHistogram } from "../../telemetry/metrics.js";

// A single shared duration histogram for skill executions. Created once at
// module load so every load call records against the same instrument.
const skillDurationHistogram = createDurationHistogram();

/**
 * Enumerate the supporting files (scripts/, references/, assets/) for a skill
 * directory, excluding SKILL.md, capped at a fixed number of entries.
 * @param {string} skillDir - The skill directory path
 * @param {number} [limit=10] - Maximum number of files to return
 * @returns {Promise<string[]>} Array of relative file paths
 */
async function enumerateSkillFiles(skillDir, limit = 10) {
	const files = [];
	const subdirs = ["scripts", "references", "assets"];

	for (const subdir of subdirs) {
		if (files.length >= limit) break;
		const dir = join(skillDir, subdir);
		try {
			const entries = await readdir(dir, { withFileTypes: true });
			for (const entry of entries) {
				if (files.length >= limit) break;
				if (entry.isDirectory()) continue;
				files.push(relative(skillDir, join(dir, entry.name)));
			}
		} catch (_err) {
			// Directory does not exist — skip.
		}
	}

	return files;
}

/**
 * Core logic for the `load` action. Loads a skill's SKILL.md body and a sampled
 * inventory of its supporting files (scripts/, references/, assets/) on demand,
 * so the agent can deterministically execute a skill's instructions.
 * @param {object} input - The action input
 * @param {object} [options] - Runtime options
 * @param {object} [options.registry] - SkillRegistry instance
 * @returns {Promise<{ name: string, body: string, directory: string, files: string[], includeTools: string[] }>}
 */
export async function loadSkillImpl(input, options = {}) {
	const { name } = input;
	const registry = options.registry;

	if (!registry || typeof registry.get !== "function") {
		return {
			name,
			body: "",
			directory: "",
			files: [],
			includeTools: [],
			error: "Skill registry is unavailable.",
		};
	}

	const skill = registry.get(name);
	if (!skill) {
		return {
			name,
			body: "",
			directory: "",
			files: [],
			includeTools: [],
			error: `Skill "${name}" not found.`,
		};
	}

	if (skill.disabled) {
		return {
			name,
			body: "",
			directory: "",
			files: [],
			includeTools: [],
			error: `Skill "${name}" is disabled.`,
		};
	}

	const startedAt = Date.now();
	const result = await withSkillExecutionSpan({
		skillName: name,
		fn: async () => {
			const body = await registry.getSkillBody(name);
			if (!body) {
				return {
					name,
					body: "",
					directory: skill.metadata?._directory || "",
					files: [],
					includeTools: [],
					error: `Skill "${name}" body could not be loaded.`,
				};
			}
			const directory = skill.metadata?._directory || "";
			const files = directory ? await enumerateSkillFiles(directory) : [];
			return {
				name,
				body,
				directory,
				files,
				includeTools: skill.includeTools || [],
			};
		},
	});
	skillDurationHistogram.record(Date.now() - startedAt);
	return result.result;
}

/**
 * Zod schema for the load action.
 */
export const loadSkillSchema = z.object({
	name: z.string().min(1).describe("The name of the skill to load"),
});
