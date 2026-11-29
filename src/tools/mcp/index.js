import { tool } from "@langchain/core/tools";
import { z } from "zod";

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
export async function mcpImpl(input, options = {}) {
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
 * MCP tool that enumerates configured MCP servers and their discovered tools.
 * Takes an optional server name filter and returns a structured summary of each
 * configured server (transport, command/url, headers, auth provider, agents)
 * plus the tools it exposes.
 * @param {z.infer<typeof McpToolSchema>} input - The tool input
 * @returns {Promise<Record<string, object>>} A map of server name to its summary
 */
export const mcp = tool(mcpImpl, {
	name: "mcp",
	description:
		"Inspect the configured MCP servers and the tools they expose. Enumerates configured servers from the mcp config key and lists each server's runtime-discovered tools via the MCP adapter. Accepts an optional server name filter.",
	schema: z.object({
		server: z
			.string()
			.optional()
			.describe("Optional server name to limit the enumeration to a single configured MCP server"),
	}),
});
