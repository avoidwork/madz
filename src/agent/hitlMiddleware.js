import { humanInTheLoopMiddleware } from "langchain";
import { logger } from "../shared/logger.js";

/**
 * Build the human-in-the-loop middleware from the `agent.interruptOn` config
 * section (issue #2872).
 *
 * Each configured tool name is validated against the registered orchestrator
 * tool set: unknown names are logged and skipped (fail-soft, matching the
 * `compiledGraphs` precedent) so a typo never blocks startup. Object entries
 * carry a `rejectionMessage` fallback — when the user rejects without their own
 * text, `applyRejectionMessage()` fills the configured message into the reject
 * decision at resume time.
 *
 * @param {Object} config - The loaded madz config (`config.agent.interruptOn`)
 * @param {string[]} toolNames - Registered orchestrator tool names
 * @returns {Object|null} The HITL middleware instance, or null when no tool
 *   is configured (feature off — no middleware registered)
 */
export function buildHitlMiddleware(config, toolNames) {
	const interruptOn = config?.agent?.interruptOn;
	if (!interruptOn || typeof interruptOn !== "object") return null;

	const known = new Set(Array.isArray(toolNames) ? toolNames : []);
	const resolved = {};
	let skipped = 0;

	for (const [toolName, policy] of Object.entries(interruptOn)) {
		if (!known.has(toolName)) {
			logger.warn(
				{ tool: toolName },
				`[hitl] interruptOn entry "${toolName}" does not match a registered tool — skipped`,
			);
			skipped += 1;
			continue;
		}
		if (policy === true) {
			// Pause and allow every decision.
			resolved[toolName] = true;
		} else if (policy === false) {
			// Explicit auto-approve — keep the entry so the intent is recorded.
			resolved[toolName] = false;
		} else if (policy && typeof policy === "object") {
			resolved[toolName] = {
				allowedDecisions: policy.allowedDecisions,
				...(policy.description && { description: policy.description }),
			};
		}
	}

	if (Object.keys(resolved).length === 0) {
		if (skipped > 0) {
			logger.warn(
				{ skipped },
				"[hitl] all interruptOn entries were invalid — no approval middleware registered",
			);
		}
		return null;
	}

	return humanInTheLoopMiddleware({ interruptOn: resolved });
}
