/**
 * Task dispatch module: provides the `task(name, instruction)` function
 * for interpreter-dispatched subagent delegation, with depth bounding,
 * self-delegation rejection, and privilege checking.
 */

/**
 * Error thrown when a task dispatch fails.
 */
export class TaskDispatchError extends Error {
	/**
	 * @param {string} message - Description of the failure
	 */
	constructor(message) {
		super(message);
		this.name = "TaskDispatchError";
		this.code = "ETASKDISPATCH";
	}
}

/**
 * Create a task dispatcher for a subagent's interpreter context.
 *
 * The returned `task(name, instruction)` function dispatches to the named
 * subagent, enforcing depth bounds, self-delegation rejection, and privilege
 * checks. Each nested dispatcher increments the depth counter.
 * @param {object} opts - Dispatcher options
 * @param {Map<string, object>} opts.registry - Map of subagent name → definition
 * @param {number} [opts.maxDepth=3] - Maximum delegation depth
 * @param {string} opts.callerName - The calling subagent's name
 * @param {string[]} [opts.callerPermissions=[]] - Tools the caller may use
 * @param {number} [opts.currentDepth=0] - Current depth in the chain
 * @returns {function(string, string): Promise<object>} The task() function
 */
export function createTaskDispatcher(opts) {
	const {
		registry,
		maxDepth = 3,
		callerName,
		callerPermissions = [],
		currentDepth = 0,
	} = opts;

	/**
	 * Dispatch a task to a named subagent.
	 * @param {string} name - Target subagent name
	 * @param {string} instruction - The instruction to delegate
	 * @returns {Promise<object>} The target's result
	 * @throws {TaskDispatchError} On validation failure
	 */
	async function task(name, instruction) {
		// Validate inputs.
		if (typeof name !== "string" || name.trim() === "") {
			throw new TaskDispatchError("task() requires a non-empty subagent name");
		}
		if (typeof instruction !== "string" || instruction.trim() === "") {
			throw new TaskDispatchError("task() requires a non-empty instruction");
		}

		// Self-delegation check.
		if (name === callerName) {
			throw new TaskDispatchError(
				`Subagent "${callerName}" cannot delegate to itself`,
			);
		}

		// Depth check.
		if (currentDepth >= maxDepth) {
			throw new TaskDispatchError(
				`Maximum delegation depth (${maxDepth}) exceeded`,
			);
		}

		// Target existence check.
		const target = registry.get(name);
		if (!target) {
			throw new TaskDispatchError(
				`Subagent "${name}" is not registered`,
			);
		}

		// Privilege check: caller's permissions must be a superset of target's.
		const targetPermissions = target.tools || [];
		const callerSet = new Set(callerPermissions);
		const missing = targetPermissions.filter((p) => !callerSet.has(p));
		if (missing.length > 0) {
			throw new TaskDispatchError(
				`Subagent "${callerName}" lacks permissions to delegate to "${name}": ` +
					`missing ${missing.join(", ")}`,
			);
		}

		// Dispatch: invoke the target's run function if it has one, otherwise
		// return a structured result indicating the delegation was accepted.
		if (typeof target.run === "function") {
			return target.run(instruction, {
				callerName,
				depth: currentDepth + 1,
			});
		}

		// No run function: return the delegation metadata.
		return {
			dispatched: true,
			target: name,
			instruction,
			caller: callerName,
			depth: currentDepth + 1,
		};
	}

	return task;
}