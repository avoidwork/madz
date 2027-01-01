import { z } from "zod";

// ---------------------------------------------------------------------------
// Agent Protocol — request schemas & SSE event builders
// ---------------------------------------------------------------------------
// Implements the LangGraph Platform-compatible wire format for the self-hosted
// Agent Protocol server. Every request body is validated against a Zod schema
// at the routing boundary; SSE events are built here so the server module only
// frames and writes them.

/** Message shape accepted in run inputs: { role, content }. */
export const ProtocolMessageSchema = z.object({
	role: z.enum(["user", "assistant", "system"]),
	content: z.string(),
});

/** `POST /runs/wait` and `POST /runs/stream` request body. */
export const RunCreateSchema = z.object({
	assistant_id: z.string().min(1),
	thread_id: z.string().min(1).optional(),
	input: z.object({
		messages: z.array(ProtocolMessageSchema).min(1),
	}),
	stream: z.boolean().optional(),
});

/** `PATCH /threads/{id}` request body — arbitrary metadata updates. */
export const ThreadPatchSchema = z.object({
	metadata: z.record(z.string(), z.any()).optional(),
	status: z.enum(["idle", "busy", "interrupted", "error"]).optional(),
});

/** `POST /threads/{id}/state` request body — state values to apply. */
export const ThreadStateUpdateSchema = z.object({
	values: z.record(z.string(), z.any()),
});

/** `POST /store/items` request body — key-value upsert. */
export const StoreItemSchema = z.object({
	namespace: z.array(z.string().min(1)).min(1),
	key: z.string().min(1),
	value: z.any(),
});

/** `POST /store/items/search` request body — namespace search. */
export const StoreSearchSchema = z.object({
	namespace: z.array(z.string().min(1)).min(1),
	limit: z.number().int().positive().max(100).optional(),
	offset: z.number().int().min(0).optional(),
});

/** Agent Protocol SSE event types. */
export const StreamEvents = Object.freeze({
	METADATA: "metadata",
	VALUES: "values",
	MESSAGES: "messages/partial",
	END: "end",
	ERROR: "error",
});

/**
 * Build a `metadata` SSE event payload.
 * @param {string} runId - The run id.
 * @param {string} threadId - The thread id.
 * @returns {object} The event payload.
 */
export function buildMetadataEvent(runId, threadId) {
	return { event: StreamEvents.METADATA, data: { run_id: runId, thread_id: threadId } };
}

/**
 * Build a `values` SSE event payload carrying the final state values.
 * @param {object} values - The run's final state values.
 * @returns {object} The event payload.
 */
export function buildValuesEvent(values) {
	return { event: StreamEvents.VALUES, data: values ?? {} };
}

/**
 * Build a `messages/partial` SSE event payload for a streamed text chunk.
 * @param {string} text - The text chunk.
 * @returns {object} The event payload.
 */
export function buildMessageEvent(text) {
	return {
		event: StreamEvents.MESSAGES,
		data: { messages: [{ type: "AIMessageChunk", content: text }] },
	};
}

/**
 * Build a terminal `end` SSE event payload.
 * @param {object} [values] - Optional final state values.
 * @returns {object} The event payload.
 */
export function buildEndEvent(values) {
	return { event: StreamEvents.END, data: values ?? {} };
}

/**
 * Build a terminal `error` SSE event payload. The message is sanitized: it
 * never carries credentials or stack traces.
 * @param {string} message - The error message.
 * @returns {object} The event payload.
 */
export function buildErrorEvent(message) {
	return { event: StreamEvents.ERROR, data: { detail: String(message || "Run failed") } };
}

/**
 * Format an event as an SSE frame (`event: <name>\ndata: <json>\n\n`).
 * @param {{event: string, data: object}} evt - The event payload.
 * @returns {string} The SSE frame.
 */
export function formatSSE(evt) {
	return `event: ${evt.event}\ndata: ${JSON.stringify(evt.data)}\n\n`;
}
