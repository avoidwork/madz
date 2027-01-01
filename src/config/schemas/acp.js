import { z } from "zod";

/**
 * Editor-specific settings for ACP integration.
 * @type {z.ZodObject}
 */
export const AcpEditorSchema = z.object({
	/** Editor identifier (e.g. "zed", "jetbrains", "vscode", "neovim") */
	type: z.string().default(""),
	/** Workspace root override (defaults to cwd) */
	workspaceRoot: z.string().default(""),
	/** Whether to auto-approve tool calls without user confirmation */
	autoApprove: z.boolean().default(false),
});

/**
 * ACP (Agent Client Protocol) server configuration.
 * Controls the stdio-based ACP server that exposes madz agents to IDEs.
 * @type {z.ZodObject}
 */
export const AcpSchema = z.object({
	/** Whether the ACP server is enabled */
	enabled: z.boolean().default(false),
	/** Maximum concurrent requests (rate limiting) */
	maxConcurrentRequests: z.number().int().positive().default(5),
	/** Request timeout in milliseconds */
	requestTimeoutMs: z.number().int().positive().default(120000),
	/** Whether to expose skills to the client */
	exposeSkills: z.boolean().default(true),
	/** Whether to load memory context into the agent */
	loadMemory: z.boolean().default(true),
	/** Whether to expose slash commands */
	exposeSlashCommands: z.boolean().default(true),
	/** Editor-specific settings */
	editor: AcpEditorSchema.default({}),
});
