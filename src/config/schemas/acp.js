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
 * ACP (Agent Client Protocol) configuration.
 *
 * ACP exposes madz agents to IDEs over JSON-RPC 2.0 on the consolidated
 * woodland web server — a single route family at `POST /acp`. There is no
 * second transport: every request goes through the one server.
 * @type {z.ZodObject}
 */
export const AcpSchema = z.object({
	/** Whether the ACP route family is mounted */
	enabled: z.boolean().default(false),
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
