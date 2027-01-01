/**
 * LangGraph Platform graph factory (#2881).
 *
 * Entry point loaded by the langgraph-cli deployment tooling via the
 * `langgraph.json` descriptor at the project root. Exposes a thin async
 * factory that returns the compiled madz orchestrator agent built by
 * `createDeepAgentsOrchestrator()`.
 *
 * Design notes:
 * - No checkpointer is passed: LangGraph Platform injects its own
 *   persistence at deploy time, and madz's SQLite checkpointer would
 *   conflict with it.
 * - Errors from orchestrator construction (e.g. no enabled provider)
 *   propagate to the caller — they are never swallowed.
 * - No side effects at import time beyond the transitive imports of
 *   `deepAgents.js` itself.
 */

import { createDeepAgentsOrchestrator } from "./deepAgents.js";

/**
 * LangGraph graph factory: build the madz orchestrator agent.
 *
 * @returns {Promise<Object>} The compiled orchestrator agent (a LangGraph
 *   runnable graph) produced by `createDeepAgentsOrchestrator()`
 */
export async function makeGraph() {
	const { agent } = await createDeepAgentsOrchestrator();
	return agent;
}
