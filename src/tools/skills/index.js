/**
 * Skills domain tool — dispatches on an `action` enum.
 * `load` reads a skill's SKILL.md body; `create` writes a new skill.
 * @module tools/skills
 */

import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { loadSkillImpl, loadSkillSchema } from "./load.js";
import { createSkillImpl, createSkillSchema } from "./create.js";

export { cwd, setCwd } from "./state.js";
export { createSkillImpl } from "./create.js";
export { loadSkillImpl } from "./load.js";

// ---------------------------------------------------------------------------
// Action dispatch
// ---------------------------------------------------------------------------

/**
 * Valid actions for the skill domain tool.
 * @type {string[]}
 */
export const SKILL_ACTIONS = ["load", "create"];

/**
 * Dispatch the `skill` domain tool on its `action` field.
 * @param {object} input - Tool input with action and action-specific fields
 * @param {string} input.action - Action to perform: load or create
 * @param {object} [options] - Runtime options
 * @param {boolean} [options.filesystemWrite] - Whether `filesystem:write` is enabled
 * @returns {Promise<{ ok: boolean, error?: string }>} Structured result
 */
export async function skillImpl(input, options = {}) {
	const { action, ...actionInput } = input;

	if (!action || !SKILL_ACTIONS.includes(action)) {
		return {
			ok: false,
			error: `Invalid action: ${action}. Must be one of: ${SKILL_ACTIONS.join(", ")}`,
		};
	}

	if (action === "create" && options.filesystemWrite === false) {
		return {
			ok: false,
			error: "The create action requires the filesystem:write permission",
		};
	}

	switch (action) {
		case "load":
			return loadSkillImpl(actionInput, options);
		case "create":
			return createSkillImpl(actionInput, options);
		default:
			return { ok: false, error: `Invalid action: ${action}` };
	}
}

// ---------------------------------------------------------------------------
// Zod schema
// ---------------------------------------------------------------------------

/**
 * Schema for the skill domain tool.
 *
 * A single flat object with an `action` enum so the serialized JSON schema is
 * a plain object rather than a top-level `oneOf`. Per-action field validity is
 * enforced in `superRefine` against the action's own requirements.
 */
export const skillSchema = z
	.object({
		action: z.enum(SKILL_ACTIONS).describe("The skill operation to perform"),
		name: z.string().optional().describe("The name of the skill (both actions)"),
		description: z.string().optional().describe("What the skill does (create action)"),
		permissions: z.array(z.string()).optional().describe("Permission scopes (create action)"),
		license: z.string().optional().describe("Open-source license (create action)"),
		compatibility: z.string().optional().describe("Environment requirements (create action)"),
		metadata: z.record(z.string()).optional().describe("Key-value metadata (create action)"),
		scaffoldScripts: z.boolean().optional().describe("Scaffold a scripts/ directory (create)"),
	})
	.superRefine((data, ctx) => {
		const { action } = data;
		// Reject fields that only apply to a different action.
		const rejectField = (field, allowedActions) => {
			if (data[field] !== undefined && !allowedActions.includes(action)) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: [field],
					message: `'${field}' is only valid for the '${allowedActions.join("' or '")}' action`,
				});
			}
		};
		rejectField("description", ["create"]);
		rejectField("permissions", ["create"]);
		rejectField("license", ["create"]);
		rejectField("compatibility", ["create"]);
		rejectField("metadata", ["create"]);
		rejectField("scaffoldScripts", ["create"]);

		if (!data.name) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["name"],
				message: `name is required for the '${action}' action`,
			});
		}

		if (action === "create" && !data.description) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["description"],
				message: "description is required for the 'create' action",
			});
		}
	});

// ---------------------------------------------------------------------------
// LangChain Tool instance
// ---------------------------------------------------------------------------

/**
 * LangChain Tool instance for the skills domain.
 */
export const skill = tool(skillImpl, {
	name: "skill",
	description:
		"Skills domain tool. Dispatches on an `action` enum: `load` (return the full SKILL.md body plus a sampled inventory of the skill's supporting files) and `create` (create a new Agent Skills spec-compliant skill, validating name and description before writing). The create action requires the filesystem:write permission.",
	schema: skillSchema,
});