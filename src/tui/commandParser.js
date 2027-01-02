import { formatCommandHelp } from "./commandHelp.js";

/**
 * Command parser that handles `/command` syntax with a dispatch table.
 * Supports commands like: `/config set`, `/provider set`, `/schedule list`,
 * `/clear`, `/quit`, `/gc`, etc.
 */
export class CommandParser {
	#dispatch = new Map();

	constructor() {
		// Register default commands
		this.#register("quit", (_args, _ctx) => {
			return { action: "quit", value: true, message: "Quitting." };
		});

		this.#register("exit", (_args, _ctx) => {
			return { action: "quit", value: true, message: "Quitting." };
		});

		this.#register("provider", (args, ctx) => {
			if (args[0] === "set" && args[1]) {
				// Parsing stays synchronous; the caller performs the switch because it
				// has to rebuild the agent. Session state is updated only once that succeeds,
				// so it can never claim a provider that is not the one in use.
				return { action: "provider", subAction: "set", value: args[1] };
			}
			return {
				action: "provider",
				message: `Current provider: ${ctx._sessionState.getProvider()}`,
			};
		});

		this.#register("config", (args, ctx) => {
			if (args[0] === "set" && args[1]) {
				// args = ["set", "<path>", "<value>"]
				// Split path on colons and hyphens: "telemetry.enabled:true" → ["telemetry", "enabled", "true"]
				const result = this.#setConfig(ctx, args[1].split(/[-:]/).join("."), args[2] || undefined);
				if (result) return result;
			}
			if (args[0]) {
				// args = ["<path>", "<value>"] (without "set")
				// Split path on colons and hyphens: "telemetry.enabled:true" → ["telemetry", "enabled", "true"]
				const result = this.#setConfig(ctx, args[0].split(/[-:]/).join("."), args[1] || undefined);
				if (result) return result;
			}
			return { action: "config", message: "Usage: /config set <path> <value>" };
		});

		this.#register("schedule", (args, ctx) => {
			if (!args[0]) {
				return { action: "schedule", list: ctx._scheduleList || [] };
			}
			const sub = args[0];
			if (sub === "list") {
				return { action: "schedule", subAction: "list", list: ctx._scheduleList || [] };
			}
			if (sub === "pause" && args[1]) {
				ctx._schedulePause(args[1]);
				return { action: "schedule", subAction: "pause", name: args[1] };
			}
			if (sub === "resume" && args[1]) {
				ctx._scheduleResume(args[1]);
				return { action: "schedule", subAction: "resume", name: args[1] };
			}
			if (sub === "run-now" && args[1]) {
				return { action: "schedule", subAction: "run-now", name: args[1] };
			}
			return { action: "schedule", message: `Unknown subcommand: ${sub}` };
		});

		this.#register("projects", (args, ctx) => {
			if (args[0] === "clear") {
				if (ctx._clearActiveProject) {
					ctx._clearActiveProject();
					return { action: "project", subAction: "clear", message: "Active project cleared." };
				}
				return { action: "project", message: "Project state unavailable." };
			}
			return { action: "view", value: "projects", message: "Switching to projects view." };
		});

		this.#register("clear", (_args, _ctx) => {
			return {
				action: "clear",
				message: "Conversation cleared.",
			};
		});

		this.#register("new", (_args, _ctx) => {
			return { action: "new", message: "New session started." };
		});

		// View-switching commands
		for (const [cmd, view] of [
			["sessions", "sessions"],
			["memories", "memories"],
			["skills", "skills"],
			["settings", "settings"],
			["subagents", "subagents"],
			["system", "system"],
		]) {
			this.#register(cmd, (_args, _ctx) => {
				return { action: "view", value: view, message: `Switching to ${view} view.` };
			});
		}

		this.#register("help", (_args, _ctx) => {
			return {
				action: "help",
				message: formatCommandHelp(),
			};
		});

		this.#register("gc", (args, ctx) => {
			if (args[0] === "status") {
				const gcInfo = ctx._gcStatus ? ctx._gcStatus() : null;
				if (gcInfo) {
					return {
						action: "gc",
						subAction: "status",
						available: gcInfo.available,
						calls: gcInfo.calls || [],
						hourCalls: gcInfo.hourCalls || 0,
						message: gcInfo.available
							? `V8 GC is available (${gcInfo.hourCalls} calls this hour)`
							: "V8 GC is not available (start with --expose-gc)",
					};
				}
				return { action: "gc", subAction: "status", message: "GC status unavailable" };
			}
			const result = ctx._gcTrigger
				? ctx._gcTrigger()
				: { triggered: false, reason: "gc not wired" };
			const msg = result.triggered
				? `GC triggered (${result.hourCalls} calls this hour)`
				: `GC ${result.reason || "skipped"}`;
			return { action: "gc", subAction: "run", ...result, message: msg };
		});

		this.#register("compact", (_args, _ctx) => {
			return { action: "compact", message: "Compacting context window." };
		});

		this.#register("reindex", (args, _ctx) => {
			const force = args.includes("--force");
			return { action: "reindex", force, message: "Reindexing active project." };
		});

		// Skill invocation: /skillName [args]
		// Handled in parse() via context._skillList — returns a skill-invoke result
		// that the conversation area routes through the deepagents skill system.
	}

	#register(name, handler) {
		this.#dispatch.set(name, handler);
	}

	/**
	 * Set a config value via the context's `_setConfigValue` handler.
	 * Returns the config-set result when the handler is present, or `null`
	 * when it is absent (so the caller can fall through to the usage message).
	 * @param {Object} ctx - The execution context
	 * @param {string} dotPath - The dot-separated config path
	 * @param {string|undefined} valueStr - The value to set
	 * @returns {Object|null} The config-set result, or `null`
	 */
	#setConfig(ctx, dotPath, valueStr) {
		if (!ctx._setConfigValue) return null;
		ctx._setConfigValue(dotPath, valueStr);
		return {
			action: "config",
			subAction: "set",
			path: dotPath,
			message: `Config: ${dotPath} set.`,
		};
	}

	/**
	 * Parse a raw input string and return a command result.
	 * Checks registered commands first, then falls back to skill registry.
	 * @param {string} input - The raw input (e.g., "/config set telemetry.enabled true")
	 * @param {Object} context - The execution context with module references
	 * @returns {Object|null} Parsed command result
	 */
	parse(input, context) {
		if (!input || typeof input !== "string") return null;
		const trimmed = input.trim();
		if (!trimmed.startsWith("/")) return null;

		const parts = trimmed.slice(1).trim().split(/\s+/);
		const commandName = parts[0];
		const args = parts.slice(1);

		// 1. Check registered commands first
		const handler = this.#dispatch.get(commandName);
		if (handler) {
			return handler(args, context);
		}

		// 2. Fall back to skill invocation — route through the deepagents skill system
		if (context?._skillList && context._skillList.includes(commandName)) {
			return {
				action: "skill",
				subAction: "invoke",
				name: commandName,
				args,
			};
		}

		// 3. Unknown command
		return {
			action: "unknown",
			message: `Unknown command: /${commandName}. Type /help for available commands.`,
		};
	}

	/**
	 * Check if an input is a command (starts with "/".)
	 * @param {string} input
	 * @returns {boolean}
	 */
	isCommand(input) {
		return input && typeof input === "string" && input.trim().startsWith("/");
	}

	/**
	 * Check if a command opens a view (e.g. /skills, /subagents, /memories).
	 * View-switching commands are pure panel switches — they should not
	 * interrupt an in-flight stream. Determined by parsing the input and
	 * checking the resulting action, so it stays correct as commands are added.
	 * @param {string} input
	 * @returns {boolean}
	 */
	isViewCommand(input) {
		const result = this.parse(input, {});
		return result?.action === "view";
	}

	/**
	 * Get a list of all registered commands (excludes internal/fallback commands).
	 * @returns {string[]}
	 */
	listCommands() {
		return Array.from(this.#dispatch.keys()).filter((k) => !k.startsWith("_"));
	}

	/**
	 * Check if a command exists.
	 * @param {string} name
	 * @returns {boolean}
	 */
	hasCommand(name) {
		return this.#dispatch.has(name);
	}
}
