import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { loadConfig } from "../../config/loader.js";
import { logger } from "../../shared/logger.js";

/**
 * Default path to the MCP OAuth token store, keyed by server name.
 * Derived from the immutable application root (`config.appPath`) so it is
 * independent of the process working directory.
 */
const DEFAULT_TOKEN_STORE = join(loadConfig().appPath, "memory", "mcp_auth.json");

/**
 * Zod schema for the `mcp` tool.
 *
 * A single flat object with an `action` enum (`list` | `tokens`) so the
 * serialized JSON schema is a plain object rather than a top-level `oneOf`.
 * Per-action requirements are enforced in `superRefine`; madz's own dispatch
 * still branches on `action`. This keeps every provider (including GitHub
 * Copilot, which rejects top-level `oneOf` tool schemas) happy.
 *
 * `server` is optional only for `action: "list"` and is required for
 * `action: "tokens"` — there is no use case for retrieving every service's
 * tokens at once, so `tokens` must name the server.
 *
 * @type {z.ZodEffects<z.ZodObject, {action: "list" | "tokens"} & {server?: string}, unknown>}
 */
export const McpToolSchema = z
	.object({
		action: z
			.enum(["list", "tokens"])
			.describe(
				"Action to perform: list configured MCP servers and their tools, or retrieve access tokens / auth status for a server",
			),
		server: z
			.string()
			.optional()
			.describe(
				"Server name to limit the action to. Optional for 'list' (defaults to all servers); required for 'tokens'.",
			),
	})
	.superRefine((data, ctx) => {
		// 'tokens' must name a server — there is no use case for every service's
		// tokens at once.
		if (data.action === "tokens" && !data.server) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["server"],
				message: "server is required when action is 'tokens'",
			});
		}
	});

/**
 * Enumerate the configured MCP servers and their runtime-discovered tools.
 * Reads the `mcp` config key, surfaces each server's transport/connection
 * details, and lists the tools the MCP adapter discovered for that server
 * (matching on the `<server>_` name prefix used at registration).
 * @param {z.infer<typeof McpToolSchema>} input - The tool input
 * @param {object} [options] - Runtime options
 * @param {object} [options.mcpConfig] - The `mcp` config record of named servers
 * @param {object[]} [options.mcpAdapters] - The MCPAdapter instances, one per server
 * @returns {Promise<Record<string, object>>} A map of server name to its summary
 */
export async function mcpListImpl(input, options = {}) {
	const { server } = input;
	const mcpConfig = options.mcpConfig || {};
	const adapters = options.mcpAdapters || [];

	const entries = Object.entries(mcpConfig);
	const filtered = server ? entries.filter(([name]) => name === server) : entries;

	const result = {};
	for (const [name, config] of filtered) {
		const { transport, command, args, url, headers, authProvider, agents } = config;
		const summary = { transport };

		if (command) summary.command = command;
		if (args) summary.args = args;
		if (url) summary.url = url;
		if (headers) summary.headers = headers;
		if (authProvider) summary.authProvider = authProvider;
		if (agents) summary.agents = agents;

		summary.tools = [];
		// Each configured server has its own adapter, so find the one that
		// serves this server name.
		const adapter = adapters.find((a) => a.config?.servers?.[name]);
		if (!adapter) {
			summary.error = "MCP adapter is unavailable.";
		} else {
			try {
				const discovered = await adapter.listTools();
				summary.tools = discovered.map((t) => t.name);
			} catch (err) {
				summary.error = err.message;
			}
		}

		result[name] = summary;
	}

	return result;
}

/**
 * Retrieve the access token and auth status for a single named MCP server.
 * Reads the persisted token store (`memory/mcp_auth.json`) keyed by server
 * name and reports whether a token entry exists, whether the access token is
 * present and valid (not expired), the access token value, whether a refresh
 * token is present, and the `expires_at`/`expires_in` when available.
 *
 * The access token value is surfaced only when explicitly requested and is
 * never logged at the structured-log level.
 * @param {z.infer<typeof McpToolSchema>} input - The tool input
 * @param {object} [options] - Runtime options
 * @param {string} [options.tokenStorePath] - Path to the token store file (default: `memory/mcp_auth.json`)
 * @returns {Promise<object>} A structured report of the server's auth status
 */
export async function mcpTokensImpl(input, options = {}) {
	const { server } = input;
	const tokenStorePath = options.tokenStorePath || DEFAULT_TOKEN_STORE;

	let store = {};
	try {
		const data = await readFile(tokenStorePath, "utf-8");
		store = JSON.parse(data);
	} catch (err) {
		// Missing or malformed token store — treat as no tokens, but log so the
		// failure is not silent.
		logger.debug(`Failed to read MCP token store ${tokenStorePath}: ${err.message}`);
		return {
			server,
			present: false,
			valid: false,
			accessToken: undefined,
			hasRefreshToken: false,
			expiresAt: undefined,
			expiresIn: undefined,
		};
	}

	const entry = store?.[server];
	if (!entry) {
		return {
			server,
			present: false,
			valid: false,
			accessToken: undefined,
			hasRefreshToken: false,
			expiresAt: undefined,
			expiresIn: undefined,
		};
	}

	const accessToken = entry.access_token;
	const hasRefreshToken = Boolean(entry.refresh_token);
	const expiresAt = entry.expires_at;
	const expiresIn = entry.expires_in;

	// Mirror `authProvider._isExpired`: use `expires_at` (epoch seconds) or
	// `expires_in` (seconds from `issued_at`) when present. When neither is
	// available the token is treated as not expired.
	let valid = Boolean(accessToken);
	if (valid && expiresAt) {
		valid = Date.now() / 1000 < expiresAt;
	} else if (valid && expiresIn) {
		valid = Date.now() / 1000 < (entry.issued_at ?? 0) + expiresIn;
	}

	return {
		server,
		present: true,
		valid,
		accessToken,
		hasRefreshToken,
		expiresAt,
		expiresIn,
	};
}

/**
 * Dispatch a `mcp` tool invocation to the list or tokens implementation.
 * @param {z.infer<typeof McpToolSchema>} input - The tool input
 * @param {object} [options] - Runtime options
 * @returns {Promise<object>} The list summary or token/auth status report
 */
export async function mcpImpl(input, options = {}) {
	if (input.action === "tokens") {
		return mcpTokensImpl(input, options);
	}
	return mcpListImpl(input, options);
}

/**
 * MCP tool that inspects configured MCP servers and their auth status.
 * Use `action: "list"` to enumerate configured servers and their discovered
 * tools, or `action: "tokens"` to retrieve the access token and auth status
 * for a single named server from the persisted token store.
 * @param {z.infer<typeof McpToolSchema>} input - The tool input
 * @returns {Promise<object>} The list summary or token/auth status report
 */
export const mcp = tool(mcpImpl, {
	name: "mcp",
	description:
		"Inspect the configured MCP servers and their auth status. Use action 'list' to enumerate configured servers from the mcp config key and list each server's runtime-discovered tools via the MCP adapter (accepts an optional server name filter). Use action 'tokens' to retrieve the access token and auth status for a single named server from the persisted token store (server is required).",
	schema: McpToolSchema,
});
