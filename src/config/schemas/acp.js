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
 * Controls the ACP server that exposes madz agents to IDEs over stdio
 * (default) or a woodland-based HTTP transport for containerized setups.
 * @type {z.ZodObject}
 */
export const AcpSchema = z.object({
	/** Whether the ACP server is enabled */
	enabled: z.boolean().default(false),
	/** Transport binding: "stdio" (default, backward compatible) or "http" (mounts POST /acp on the consolidated webRelay server) */
	transport: z.enum(["stdio", "http"]).default("stdio"),
	/** Auth credentials for the http transport (Bearer API key or HS256 JWT); env-interpolatable */
	auth: z
		.object({
			/** Legacy single API key */
			apiKey: z.string().optional(),
			/** Multi-user keys `userId:secret[:role];...` */
			apiKeys: z.string().optional(),
			/** HS256 signing secret for JWT verification */
			jwtSecret: z.string().optional(),
		})
		.default({}),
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
