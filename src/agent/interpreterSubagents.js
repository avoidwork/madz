import { createMiddleware, ToolMessage } from "langchain";

/**
 * Default maximum number of concurrent `task()` subagent dispatches per
 * interpreter evaluation. Bounds model rate-limit pressure and cost; the
 * library queues excess dispatches until permits free up.
 * @type {number}
 */
export const DEFAULT_INTERPRETER_SUBAGENT_CONCURRENCY = 8;

/**
 * Validate the interpreter subagent configuration and build the options for
 * `createCodeInterpreterMiddleware` that activate the `@langchain/quickjs`
 * subagent bridge (issue #2870).
 *
 * The bridge installs a frozen `task()` global in the QuickJS REPL that
 * dispatches configured subagents programmatically. This builder validates
 * the madz-side configuration before the bridge goes live:
 *
 * - `agent.interpreterSubagentConcurrency` must be a positive integer when
 *   provided (default: {@link DEFAULT_INTERPRETER_SUBAGENT_CONCURRENCY}).
 * - `agent.interpreterSubagents` is an optional allowlist of dispatchable
 *   subagent names. Every entry must be a non-empty string naming a
 *   configured subagent; duplicates are rejected. When absent or empty, all
 *   configured subagents are dispatchable (default-on, matching the library
 *   default).
 *
 * Validation errors throw at agent-build time — never silently.
 *
 * @param {Object} config - The resolved madz config (reads `config.agent`)
 * @param {string[]} subagentNames - Names of the configured subagents
 * @returns {{subagents: true, maxSubagentConcurrency: number}} Options for
 *   `createCodeInterpreterMiddleware`
 * @throws {Error} When the concurrency or allowlist configuration is invalid
 */
export function buildInterpreterSubagentOptions(config, subagentNames) {
	const agentConfig = config?.agent ?? {};
	const concurrency = agentConfig.interpreterSubagentConcurrency;

	if (concurrency !== undefined) {
		if (typeof concurrency !== "number" || !Number.isInteger(concurrency) || concurrency < 1) {
			throw new Error("agent.interpreterSubagentConcurrency must be a positive integer");
		}
	}

	const allowlist = agentConfig.interpreterSubagents;
	if (allowlist !== undefined) {
		if (!Array.isArray(allowlist)) {
			throw new Error("agent.interpreterSubagents must be an array of strings");
		}
		const configured = new Set(subagentNames ?? []);
		const seen = new Set();
		for (const name of allowlist) {
			if (typeof name !== "string" || name.length === 0) {
				throw new Error("agent.interpreterSubagents entries must be non-empty strings");
			}
			if (seen.has(name)) {
				throw new Error(`agent.interpreterSubagents contains a duplicate entry: "${name}"`);
			}
			seen.add(name);
			if (!configured.has(name)) {
				throw new Error(`agent.interpreterSubagents names an unknown subagent: "${name}"`);
			}
		}
	}

	return {
		subagents: true,
		maxSubagentConcurrency: concurrency ?? DEFAULT_INTERPRETER_SUBAGENT_CONCURRENCY,
	};
}

/**
 * Build the allowlist enforcement middleware for interpreter-dispatched
 * subagents (issue #2870).
 *
 * The `@langchain/quickjs` bridge dispatches whatever `subagent_type` the
 * guest code passes; it has no allowlist concept. This middleware intercepts
 * `task` tool calls (both direct orchestrator calls and the `task()` global
 * inside the interpreter, which routes through the same tool) and rejects
 * dispatches whose `subagent_type` is outside the configured allowlist
 * before the subagent runs. When no allowlist is configured, every call
 * passes through untouched.
 *
 * @param {Object} config - The resolved madz config (reads `config.agent`)
 * @returns {Object} A langchain middleware instance (pass-through when no
 *   allowlist is configured)
 */
export function createInterpreterAllowlistMiddleware(config) {
	const allowlist = config?.agent?.interpreterSubagents;
	const allowed = Array.isArray(allowlist) && allowlist.length > 0 ? new Set(allowlist) : null;

	return createMiddleware({
		name: "InterpreterSubagentAllowlist",
		wrapToolCall: async (request, handler) => {
			if (!allowed || request.toolCall?.name !== "task") {
				return handler(request);
			}
			const subagentType = request.toolCall?.args?.subagent_type;
			if (typeof subagentType === "string" && allowed.has(subagentType)) {
				return handler(request);
			}
			return new ToolMessage({
				tool_call_id: request.toolCall?.id ?? "",
				content:
					`Error: subagent type "${String(subagentType)}" is not allowed by ` +
					`agent.interpreterSubagents. Allowed types: ${[...allowed].join(", ")}`,
				status: "error",
			});
		},
	});
}
