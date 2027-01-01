/**
 * LangGraph Stream Mapper
 *
 * Translates madz's internal stream events (from `src/stream/consume.js`) into
 * LangGraph-protocol stream parts, the format `@langchain/react`'s `useStream`
 * hook consumes via `@langchain/langgraph-sdk`. The mapper is pure (no HTTP,
 * no I/O) so it is unit-testable in isolation, mirroring `aguiMapper.js`.
 *
 * Stream parts:
 * - `metadata` — run identity (threadId, runId), emitted once at run start
 * - `messages` — assistant text deltas, in order
 * - `values` — full custom state snapshot at run start
 * - `updates` — JSON Patch operations for state changes after the run
 * - `custom` — subagent snapshots (`subagents`), reasoning, tool events,
 *   interrupts, and unknown event types
 * - `end` — terminal event carrying the run result
 * - `error` — terminal event carrying the failure
 *
 * @see https://docs.langchain.com/oss/javascript/langgraph/streaming
 */

import { randomUUID } from "node:crypto";
import { computeJsonPatch } from "./aguiMapper.js";

/** Subagent lifecycle status values in the discovery snapshot. */
export const SubagentStatus = {
	RUNNING: "running",
	COMPLETED: "completed",
	ERROR: "error",
};

/**
 * Extract the stable per-subagent id from a subagent-scoped namespace. A
 * subagent run is nested under a `tools:<id>` segment, so the id is the text
 * after the `tools:` prefix of the first matching segment.
 * @param {unknown} namespace - The stream namespace array (e.g. `["tools:<id>"]`).
 * @returns {string | undefined} The subagent id, or undefined when not subagent-scoped.
 */
function subagentId(namespace) {
	if (!Array.isArray(namespace)) return undefined;
	for (const part of namespace) {
		if (typeof part === "string" && part.startsWith("tools:")) return part.slice("tools:".length);
	}
	return undefined;
}

/**
 * Create a LangGraph stream mapper instance. Tracks the subagent discovery
 * snapshot and the last known state so it can emit `values`/`updates` parts.
 *
 * @param {Object} [options]
 * @param {string} [options.threadId] - Thread ID for the run
 * @param {string} [options.runId] - Run ID (generated if omitted)
 * @returns {Object} The mapper instance
 */
export function createLangGraphStreamMapper(options = {}) {
	const threadId = options.threadId || randomUUID();
	const runId = options.runId || randomUUID();

	/** Subagent discovery snapshot keyed by subagent id. */
	const subagents = new Map();
	/** Last known custom state, for `updates` patch computation. */
	let lastState = null;
	/** Whether the metadata part has been emitted. */
	let metadataEmitted = false;

	/**
	 * Emit the `metadata` part. Called once at the beginning of a run.
	 * @returns {Object|null} The stream part, or null if already emitted.
	 */
	function emitMetadata() {
		if (metadataEmitted) return null;
		metadataEmitted = true;
		return { type: "metadata", threadId, runId };
	}

	/**
	 * Emit a `values` part carrying the full custom state snapshot.
	 * @param {Object} state - The full state object.
	 * @returns {Object} The stream part.
	 */
	function emitValues(state) {
		lastState = state;
		return { type: "values", values: state };
	}

	/**
	 * Emit an `updates` part with JSON Patch operations for state changes
	 * since the last `values` emission.
	 * @param {Object} state - The new state object.
	 * @returns {Object} The stream part.
	 */
	function emitUpdates(state) {
		const patch = computeJsonPatch(lastState, state);
		lastState = state;
		return { type: "updates", updates: patch };
	}

	/**
	 * Emit a `custom` part.
	 * @param {string} name - The custom event name.
	 * @param {Object} value - The custom event payload.
	 * @returns {Object} The stream part.
	 */
	function emitCustom(name, value) {
		return { type: "custom", event: name, data: value };
	}

	/**
	 * Emit the terminal `end` part.
	 * @param {Object} [result] - Optional result payload.
	 * @returns {Object} The stream part.
	 */
	function emitEnd(result = {}) {
		return { type: "end", data: result };
	}

	/**
	 * Emit the terminal `error` part.
	 * @param {string} message - The error message.
	 * @returns {Object} The stream part.
	 */
	function emitError(message) {
		return { type: "error", message };
	}

	/**
	 * Ensure a subagent snapshot entry exists and return it.
	 * @param {Object} chunk - The subagent-scoped stream chunk.
	 * @returns {Object} The snapshot entry.
	 */
	function ensureSubagent(chunk) {
		const id = subagentId(chunk.namespace) || chunk.namespace?.join?.("/") || "unknown";
		let entry = subagents.get(id);
		if (!entry) {
			entry = {
				id,
				subagentType: undefined,
				description: undefined,
				status: SubagentStatus.RUNNING,
			};
			subagents.set(id, entry);
		}
		if (chunk.subagentType && !entry.subagentType) entry.subagentType = chunk.subagentType;
		if (chunk.description && !entry.description) entry.description = chunk.description;
		return entry;
	}

	/**
	 * Emit the current subagent discovery snapshot as a `subagents` custom part.
	 * @returns {Object} The stream part.
	 */
	function emitSubagents() {
		return emitCustom("subagents", { subagents: [...subagents.values()] });
	}

	/**
	 * Map a madz streaming callback chunk to one or more LangGraph stream parts.
	 *
	 * @param {Object} chunk - The madz stream event from consume.js.
	 * @returns {Object[]} Array of stream parts (0 or more).
	 */
	function mapEvent(chunk) {
		const parts = [];

		// Ensure metadata precedes any content
		if (!metadataEmitted) {
			const meta = emitMetadata();
			if (meta) parts.push(meta);
		}

		switch (chunk.type) {
			case "message": {
				parts.push({
					type: "messages",
					messages: [
						{
							type: "ai",
							content: chunk.text ?? "",
							id: chunk.id ?? chunk.index,
						},
					],
				});
				break;
			}
			case "reasoning": {
				parts.push(emitCustom("reasoning", { text: chunk.text }));
				break;
			}
			case "on_tool_start": {
				parts.push(
					emitCustom("tool_start", {
						name: chunk.name,
						input: chunk.data?.input,
					}),
				);
				break;
			}
			case "on_tool_end": {
				parts.push(
					emitCustom("tool_end", {
						name: chunk.name,
						output: chunk.data?.output,
					}),
				);
				break;
			}
			case "tool": {
				parts.push(
					emitCustom("tool_result", {
						name: chunk.name,
						text: chunk.text,
					}),
				);
				break;
			}
			case "subagent_message":
			case "subagent_reasoning":
			case "subagent_tool_start":
			case "subagent_tool_end":
			case "subagent_done":
			case "subagent_error": {
				const entry = ensureSubagent(chunk);
				if (chunk.type === "subagent_done") entry.status = SubagentStatus.COMPLETED;
				if (chunk.type === "subagent_error") entry.status = SubagentStatus.ERROR;
				parts.push(emitSubagents());
				break;
			}
			case "async_subagent_notification": {
				parts.push(
					emitCustom("async_subagent_notification", {
						text: chunk.text,
						data: chunk.data,
					}),
				);
				break;
			}
			case "clarify":
			case "toolApproval": {
				parts.push(
					emitCustom("interrupt", {
						kind: chunk.type,
						question: chunk.question,
						choices: chunk.choices,
						actionRequests: chunk.actionRequests,
						reviewConfigs: chunk.reviewConfigs,
						interruptId: chunk.interruptId,
					}),
				);
				break;
			}
			default: {
				// Unknown event types are forwarded as custom parts without failing
				parts.push(emitCustom("raw", { chunk }));
				break;
			}
		}

		return parts;
	}

	return {
		threadId,
		runId,
		emitMetadata,
		emitValues,
		emitUpdates,
		emitCustom,
		emitEnd,
		emitError,
		mapEvent,
	};
}
