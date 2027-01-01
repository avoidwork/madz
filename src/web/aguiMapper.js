/**
 * AG-UI Event Mapper
 *
 * Translates madz's internal stream events (from `src/stream/consume.js`) into
 * AG-UI protocol event types. The AG-UI spec defines a typed event stream for
 * agent-to-frontend communication: lifecycle, text deltas, tool calls, state
 * snapshots/deltas, and custom events.
 *
 * @see https://github.com/ag-ui-protocol/ag-ui
 */

import { randomUUID } from "node:crypto";

// ---------------------------------------------------------------------------
// AG-UI Event Types (per the spec)
// ---------------------------------------------------------------------------

/** AG-UI event type enum. */
export const AguiEventType = {
	RUN_STARTED: "RUN_STARTED",
	RUN_FINISHED: "RUN_FINISHED",
	RUN_ERROR: "RUN_ERROR",
	STEP_STARTED: "STEP_STARTED",
	STEP_FINISHED: "STEP_FINISHED",
	TEXT_MESSAGE_START: "TEXT_MESSAGE_START",
	TEXT_MESSAGE_CONTENT: "TEXT_MESSAGE_CONTENT",
	TEXT_MESSAGE_END: "TEXT_MESSAGE_END",
	TOOL_CALL_START: "TOOL_CALL_START",
	TOOL_CALL_ARGS: "TOOL_CALL_ARGS",
	TOOL_CALL_END: "TOOL_CALL_END",
	STATE_SNAPSHOT: "STATE_SNAPSHOT",
	STATE_DELTA: "STATE_DELTA",
	CUSTOM: "CUSTOM",
	RAW: "RAW",
};

// ---------------------------------------------------------------------------
// Mapper
// ---------------------------------------------------------------------------

/**
 * Create an AG-UI event mapper instance. Tracks active message/tool-call state
 * so it can emit proper start/content/end sequences.
 *
 * @param {Object} [options]
 * @param {string} [options.threadId] - Thread ID for the run
 * @param {string} [options.runId] - Run ID (generated if omitted)
 * @returns {Object} The mapper instance
 */
export function createAguiMapper(options = {}) {
	const threadId = options.threadId || randomUUID();
	const runId = options.runId || randomUUID();

	/** Track active text messages by message ID. */
	const activeMessages = new Map();
	/** Track active tool calls by tool call ID. */
	const activeToolCalls = new Map();
	/** Whether the run has been started. */
	let runStarted = false;
	/** Last known state for delta computation. */
	let lastState = null;

	/**
	 * Emit a RUN_STARTED event. Called once at the beginning of a run.
	 * @returns {Object|null} The event, or null if already started.
	 */
	function emitRunStarted() {
		if (runStarted) return null;
		runStarted = true;
		return { type: AguiEventType.RUN_STARTED, threadId, runId };
	}

	/**
	 * Emit a RUN_FINISHED event.
	 * @param {Object} [result] - Optional result payload.
	 * @returns {Object} The event.
	 */
	function emitRunFinished(result) {
		return { type: AguiEventType.RUN_FINISHED, threadId, runId, result };
	}

	/**
	 * Emit a RUN_ERROR event.
	 * @param {string} message - Error message.
	 * @param {string} [code] - Error code.
	 * @returns {Object} The event.
	 */
	function emitRunError(message, code) {
		return { type: AguiEventType.RUN_ERROR, threadId, runId, message, code };
	}

	/**
	 * Map a madz streaming callback event to one or more AG-UI events.
	 *
	 * @param {Object} chunk - The madz stream event from consume.js.
	 * @returns {Object[]} Array of AG-UI events (0 or more).
	 */
	function mapEvent(chunk) {
		const events = [];

		// Ensure RUN_STARTED is emitted before any content
		if (!runStarted) {
			const startEvent = emitRunStarted();
			if (startEvent) events.push(startEvent);
		}

		switch (chunk.type) {
			case "message": {
				events.push(...mapMessageEvent(chunk));
				break;
			}
			case "reasoning": {
				events.push(...mapReasoningEvent(chunk));
				break;
			}
			case "on_tool_start": {
				events.push(...mapToolStartEvent(chunk));
				break;
			}
			case "on_tool_end": {
				events.push(...mapToolEndEvent(chunk));
				break;
			}
			case "tool": {
				// Tool result message — emit as tool call end if not already ended
				events.push(...mapToolResultEvent(chunk));
				break;
			}
			case "subagent_tool_start": {
				events.push(...mapSubagentToolStart(chunk));
				break;
			}
			case "subagent_tool_end": {
				events.push(...mapSubagentToolEnd(chunk));
				break;
			}
			case "subagent_message": {
				// Subagent messages are surfaced as custom events
				events.push(mapCustomEvent("subagent_message", chunk));
				break;
			}
			case "subagent_reasoning": {
				events.push(mapCustomEvent("subagent_reasoning", chunk));
				break;
			}
			case "subagent_done": {
				events.push(mapCustomEvent("subagent_done", chunk));
				break;
			}
			case "subagent_error": {
				events.push(mapCustomEvent("subagent_error", chunk));
				break;
			}
			case "async_subagent_notification": {
				events.push(mapCustomEvent("async_subagent_notification", chunk));
				break;
			}
			case "clarify": {
				// Interrupt — emit as a custom event
				events.push(mapCustomEvent("interrupt", chunk));
				break;
			}
			default: {
				// Unknown event types are forwarded as RAW
				events.push({ type: AguiEventType.RAW, event: chunk });
				break;
			}
		}

		return events;
	}

	/**
	 * Map a text message chunk to TEXT_MESSAGE_START/CONTENT/END events.
	 * @param {Object} chunk - The message chunk.
	 * @returns {Object[]} AG-UI events.
	 */
	function mapMessageEvent(chunk) {
		const events = [];
		const msgId = chunk.id || chunk.index || "default";
		const key = `msg:${msgId}`;

		if (!activeMessages.has(key)) {
			activeMessages.set(key, { id: msgId, role: "assistant" });
			events.push({
				type: AguiEventType.TEXT_MESSAGE_START,
				messageId: msgId,
				role: "assistant",
			});
		}

		if (chunk.text) {
			events.push({
				type: AguiEventType.TEXT_MESSAGE_CONTENT,
				messageId: msgId,
				delta: chunk.text,
			});
		}

		return events;
	}

	/**
	 * Map a reasoning chunk to a CUSTOM event (reasoning is not a standard
	 * AG-UI event type, but the spec allows custom events).
	 * @param {Object} chunk - The reasoning chunk.
	 * @returns {Object[]} AG-UI events.
	 */
	function mapReasoningEvent(chunk) {
		return [mapCustomEvent("reasoning", chunk)];
	}

	/**
	 * Map a tool start event to TOOL_CALL_START + TOOL_CALL_ARGS.
	 * @param {Object} chunk - The tool start chunk.
	 * @returns {Object[]} AG-UI events.
	 */
	function mapToolStartEvent(chunk) {
		const events = [];
		const callId = chunk.data?.input?.tool_call_id || randomUUID();
		const toolName = chunk.name || "unknown";

		activeToolCalls.set(callId, { id: callId, name: toolName });

		events.push({
			type: AguiEventType.TOOL_CALL_START,
			toolCallId: callId,
			toolCallName: toolName,
		});

		// Emit the input as args
		const args =
			typeof chunk.data?.input === "string"
				? chunk.data.input
				: JSON.stringify(chunk.data?.input ?? {});

		events.push({
			type: AguiEventType.TOOL_CALL_ARGS,
			toolCallId: callId,
			delta: args,
		});

		return events;
	}

	/**
	 * Map a tool end event to TOOL_CALL_END.
	 * @param {Object} chunk - The tool end chunk.
	 * @returns {Object[]} AG-UI events.
	 */
	function mapToolEndEvent(chunk) {
		const events = [];
		// Find the active tool call by name (most recent)
		let callId = null;
		for (const [id, call] of activeToolCalls) {
			if (call.name === chunk.name) {
				callId = id;
				break;
			}
		}
		if (!callId) callId = randomUUID();

		activeToolCalls.delete(callId);

		events.push({
			type: AguiEventType.TOOL_CALL_END,
			toolCallId: callId,
		});

		return events;
	}

	/**
	 * Map a tool result message to TOOL_CALL_END (if not already ended).
	 * @param {Object} chunk - The tool result chunk.
	 * @returns {Object[]} AG-UI events.
	 */
	function mapToolResultEvent(chunk) {
		// Tool results are informational; the TOOL_CALL_END was already emitted
		// by on_tool_end. We emit a custom event with the result for completeness.
		return [mapCustomEvent("tool_result", chunk)];
	}

	/**
	 * Map a subagent tool start to a custom event.
	 * @param {Object} chunk - The subagent tool start chunk.
	 * @returns {Object} AG-UI event.
	 */
	function mapSubagentToolStart(chunk) {
		return mapCustomEvent("subagent_tool_start", chunk);
	}

	/**
	 * Map a subagent tool end to a custom event.
	 * @param {Object} chunk - The subagent tool end chunk.
	 * @returns {Object} AG-UI event.
	 */
	function mapSubagentToolEnd(chunk) {
		return mapCustomEvent("subagent_tool_end", chunk);
	}

	/**
	 * Emit a STATE_SNAPSHOT event with the current state.
	 * @param {Object} state - The full state object.
	 * @returns {Object} AG-UI event.
	 */
	function emitStateSnapshot(state) {
		lastState = state;
		return {
			type: AguiEventType.STATE_SNAPSHOT,
			snapshot: state,
		};
	}

	/**
	 * Emit a STATE_DELTA event computing the diff from the last snapshot.
	 * Uses a simple JSON Patch-like format (RFC 6902 subset).
	 * @param {Object} state - The new state object.
	 * @returns {Object} AG-UI event.
	 */
	function emitStateDelta(state) {
		const patch = computeJsonPatch(lastState, state);
		lastState = state;
		return {
			type: AguiEventType.STATE_DELTA,
			delta: patch,
		};
	}

	/**
	 * Close all open messages and tool calls, emitting END events.
	 * @returns {Object[]} AG-UI events.
	 */
	function flush() {
		const events = [];
		for (const [, msg] of activeMessages) {
			events.push({
				type: AguiEventType.TEXT_MESSAGE_END,
				messageId: msg.id,
			});
		}
		activeMessages.clear();

		for (const [callId] of activeToolCalls) {
			events.push({
				type: AguiEventType.TOOL_CALL_END,
				toolCallId: callId,
			});
		}
		activeToolCalls.clear();

		return events;
	}

	/**
	 * End the current text message (call when the message turn is complete).
	 * @param {string} [msgId] - The message ID to end.
	 * @returns {Object[]} AG-UI events.
	 */
	function endMessage(msgId) {
		const events = [];
		if (msgId) {
			const key = `msg:${msgId}`;
			if (activeMessages.has(key)) {
				activeMessages.delete(key);
				events.push({
					type: AguiEventType.TEXT_MESSAGE_END,
					messageId: msgId,
				});
			}
		} else {
			// End all active messages
			for (const [, msg] of activeMessages) {
				events.push({
					type: AguiEventType.TEXT_MESSAGE_END,
					messageId: msg.id,
				});
			}
			activeMessages.clear();
		}
		return events;
	}

	/**
	 * Create a CUSTOM event from a chunk.
	 * @param {string} name - The custom event name.
	 * @param {Object} chunk - The source chunk.
	 * @returns {Object} AG-UI event.
	 */
	function mapCustomEvent(name, chunk) {
		return {
			type: AguiEventType.CUSTOM,
			name,
			value: {
				text: chunk.text,
				name: chunk.name,
				data: chunk.data,
				namespace: chunk.namespace,
				subagentType: chunk.subagentType,
				description: chunk.description,
			},
		};
	}

	return {
		threadId,
		runId,
		emitRunStarted,
		emitRunFinished,
		emitRunError,
		mapEvent,
		emitStateSnapshot,
		emitStateDelta,
		endMessage,
		flush,
	};
}

// ---------------------------------------------------------------------------
// JSON Patch computation (RFC 6902 subset: replace, add, remove)
// ---------------------------------------------------------------------------

/**
 * Compute a minimal JSON Patch (RFC 6902) between two objects.
 * Supports `add`, `remove`, and `replace` operations at the top level
 * and one level of nesting.
 *
 * @param {Object|null} oldState - Previous state (null for initial).
 * @param {Object} newState - New state.
 * @returns {Object[]} Array of patch operations.
 */
export function computeJsonPatch(oldState, newState) {
	if (oldState === null) {
		// Initial state — emit all keys as `add`
		return Object.entries(newState).map(([path, value]) => ({
			op: "add",
			path: `/${escapeJsonPointer(path)}`,
			value,
		}));
	}

	const patch = [];

	// Keys added or changed
	for (const [key, value] of Object.entries(newState)) {
		const path = `/${escapeJsonPointer(key)}`;
		if (!(key in oldState)) {
			patch.push({ op: "add", path, value });
		} else if (!deepEqual(oldState[key], value)) {
			patch.push({ op: "replace", path, value });
		}
	}

	// Keys removed
	for (const key of Object.keys(oldState)) {
		if (!(key in newState)) {
			patch.push({ op: "remove", path: `/${escapeJsonPointer(key)}` });
		}
	}

	return patch;
}

/**
 * Escape a key for use in a JSON Pointer (RFC 6901).
 * @param {string} key - The key to escape.
 * @returns {string} The escaped key.
 */
function escapeJsonPointer(key) {
	return key.replace(/~/g, "~0").replace(/\//g, "~1");
}

/**
 * Deep equality check for simple values.
 * @param {*} a - First value.
 * @param {*} b - Second value.
 * @returns {boolean} True if deeply equal.
 */
function deepEqual(a, b) {
	if (a === b) return true;
	if (a === null || b === null) return false;
	if (typeof a !== typeof b) return false;
	if (typeof a !== "object") return false;
	if (Array.isArray(a) !== Array.isArray(b)) return false;

	const keysA = Object.keys(a);
	const keysB = Object.keys(b);
	if (keysA.length !== keysB.length) return false;

	for (const key of keysA) {
		if (!deepEqual(a[key], b[key])) return false;
	}
	return true;
}
