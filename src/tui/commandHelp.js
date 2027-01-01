/**
 * Shared command help data — single source of truth for the TUI banner
 * and the `/help` command. Keeps the two in sync.
 */

export const COMMAND_GROUPS = [
	{
		group: "Chat:",
		items: ["Type naturally to chat", "Up/Down arrow: message history", "Esc: interrupt"],
	},
	{
		group: "Toggles:",
		items: [
			"Ctrl+F - toggle in-conversation search",
			"Ctrl+R - collapse/expand reasoning blocks",
			"Ctrl+T - collapse/expand tool result blocks",
			"Ctrl+O - toggle todo progress panel",
			"Tab - toggle select mode",
		],
	},
	{
		group: "Command:",
		items: [
			"/clear - clear conversation",
			"/compact - compact the context window",
			"/config set <path> <value> - update config",
			"/gc [status] - garbage collect or show GC status",
			"/help - show this list",
			"/memories - view memories panel",
			"/new - start a new session",
			"/provider [set <name>] - show or switch provider (session-only)",
			"/projects - view projects panel",
			"/projects clear - clear active project",
			"/quit, /exit - exit the app",
			"/schedule [list|pause|resume|run-now]",
			"/sessions - view sessions panel",
			"/settings - view settings panel",
			"/skills - view skills panel",
			"/subagents - view subagents panel",
			"/todos - view todo progress panel",
			"/system - view system info panel",
		],
	},
];

/**
 * Format the command help groups as a plain-text string.
 * @returns {string} The grouped help text
 */
export function formatCommandHelp() {
	return COMMAND_GROUPS.map((g) => `${g.group}\n${g.items.map((it) => "  " + it).join("\n")}`).join(
		"\n\n",
	);
}
