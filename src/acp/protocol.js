import { z } from "zod";

// ---------------------------------------------------------------------------
// ACP Protocol Types & Validation
// ---------------------------------------------------------------------------
// Implements the Agent Client Protocol (ACP) message schema for JSON-RPC 2.0
// over stdio. The protocol defines request/response pairs for agent sessions,
// tool invocations, and streaming updates.

/** JSON-RPC 2.0 request schema */
export const JsonRpcRequestSchema = z.object({
	jsonrpc: z.literal("2.0"),
	id: z.union([z.string(), z.number()]),
	method: z.string(),
	params: z.record(z.string(), z.any()).optional(),
});

/** JSON-RPC 2.0 response schema */
export const JsonRpcResponseSchema = z.object({
	jsonrpc: z.literal("2.0"),
	id: z.union([z.string(), z.number()]),
	result: z.any().optional(),
	error: z
		.object({
			code: z.number(),
			message: z.string(),
			data: z.any().optional(),
		})
		.optional(),
});

/** JSON-RPC 2.0 notification (no id) */
export const JsonRpcNotificationSchema = z.object({
	jsonrpc: z.literal("2.0"),
	method: z.string(),
	params: z.record(z.string(), z.any()).optional(),
});

/** ACP method names */
export const AcpMethods = Object.freeze({
	INITIALIZE: "acp/initialize",
	SHUTDOWN: "acp/shutdown",
	NEW_SESSION: "acp/session/new",
	SEND_MESSAGE: "acp/session/message",
	CANCEL: "acp/session/cancel",
	LIST_TOOLS: "acp/tools/list",
	LIST_SKILLS: "acp/skills/list",
	EXECUTE_TOOL: "acp/tools/execute",
});

/** ACP notification method names */
export const AcpNotifications = Object.freeze({
	STREAM_CHUNK: "acp/stream/chunk",
	TOOL_USE: "acp/tool/use",
	STATUS: "acp/status",
});

/**
 * Validate an incoming JSON-RPC message.
 * @param {unknown} raw - Parsed JSON value
 * @returns {{ valid: boolean, message?: object, error?: string }}
 */
export function validateMessage(raw) {
	if (typeof raw !== "object" || raw === null) {
		return { valid: false, error: "Message must be an object" };
	}

	// Check for notification (no id field)
	if (!("id" in raw)) {
		const result = JsonRpcNotificationSchema.safeParse(raw);
		if (result.success) {
			return { valid: true, message: result.data };
		}
		return { valid: false, error: "Invalid notification format" };
	}

	// Request or response
	const result = JsonRpcRequestSchema.safeParse(raw);
	if (result.success) {
		return { valid: true, message: result.data };
	}
	return { valid: false, error: `Invalid request: ${result.error?.message || "unknown"}` };
}

/**
 * Build a JSON-RPC 2.0 response.
 * @param {string|number} id - Request ID
 * @param {object} result - Result payload
 * @returns {object} JSON-RPC response
 */
export function buildResponse(id, result) {
	return { jsonrpc: "2.0", id, result };
}

/**
 * Build a JSON-RPC 2.0 error response.
 * @param {string|number} id - Request ID
 * @param {number} code - Error code
 * @param {string} message - Error message
 * @param {*} [data] - Additional error data
 * @returns {object} JSON-RPC error response
 */
export function buildErrorResponse(id, code, message, data) {
	const error = { code, message };
	if (data !== undefined) error.data = data;
	return { jsonrpc: "2.0", id, error };
}

/**
 * Build a JSON-RPC 2.0 notification.
 * @param {string} method - Notification method
 * @param {object} [params] - Notification params
 * @returns {object} JSON-RPC notification
 */
export function buildNotification(method, params) {
	const notification = { jsonrpc: "2.0", method };
	if (params) notification.params = params;
	return notification;
}

/** Standard JSON-RPC error codes */
export const ErrorCodes = Object.freeze({
	PARSE_ERROR: -32700,
	INVALID_REQUEST: -32600,
	METHOD_NOT_FOUND: -32601,
	INVALID_PARAMS: -32602,
	INTERNAL_ERROR: -32603,
	TIMEOUT: -32000,
	RATE_LIMITED: -32001,
});
