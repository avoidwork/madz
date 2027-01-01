import { z } from "zod";

/**
 * A TUI state projection: declares which agent state channel to render and how.
 * @type {z.ZodObject}
 */
export const ProjectionSchema = z.object({
	channel: z.string().min(1),
	renderer: z.string().min(1),
	position: z.string().default("right"),
});

/**
 * TUI configuration section.
 * @type {z.ZodObject}
 */
export const TuiSchema = z.object({
	name: z.string().default("madz"),
	overscan: z.number().int().min(0).default(10),
	mouseScrollLines: z.number().int().min(1).default(1),
	showToolResults: z.boolean().default(false),
	reasoningCollapsed: z.boolean().default(true),
	toolCallCollapsed: z.boolean().default(true),
	statusBar: z
		.object({
			model: z.boolean().default(true),
			skills: z.boolean().default(true),
			messages: z.boolean().default(true),
			context: z.boolean().default(true),
			contextPercent: z.boolean().default(false),
			tokens: z.boolean().default(true),
			quote: z.boolean().default(true),
			version: z.boolean().default(true),
			project: z.boolean().default(true),
		})
		.default({}),
	todoDashboard: z.boolean().default(true),
	projections: z.array(ProjectionSchema).default([]),
});
