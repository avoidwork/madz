/**
 * ACP — Agent Client Protocol
 *
 * Exposes the madz orchestrator to IDEs over JSON-RPC 2.0 on the consolidated
 * woodland web server: a single woodland route family at `POST /acp`. There is
 * no second transport — every request goes through the one server.
 *
 * The JSON-RPC pipeline (validate → rate-limit → initialize-gate → dispatch →
 * timeout) lives in `createAcpHandler`, which is transport-agnostic.
 *
 * @see {@link ./protocol.js} for the JSON-RPC schemas and method names
 */

import { json as jsonBody } from "body-parser";
import {
	validateMessage,
	buildResponse,
	buildErrorResponse,
	buildNotification,
	AcpMethods,
	AcpNotifications,
	ErrorCodes,
} from "./protocol.js";
import { createAuthMiddleware } from "../agentProtocol/auth.js";
import { logger } from "../shared/logger.js";

// ---------------------------------------------------------------------------
// JSON-RPC handler — transport-agnostic
// ---------------------------------------------------------------------------

/**
 * Create the transport-agnostic ACP JSON-RPC handler.
 *
 * Processes one parsed JSON value at a time and delivers results through the
 * injected sink. Shared by every transport so rate limiting, the initialize
 * gate, dispatch, and timeouts behave identically.
 *
 * @param {Object} options
 * @param {Function} options.dispatchMessage - Async handler for agent messages
 * @param {Function} [options.listTools] - Returns available tools
 * @param {Function} [options.listSkills] - Returns available skills
 * @param {Function} [options.executeTool] - Execute a tool by name
 * @param {Object} [options.config] - ACP config section
 * @param {Function} options.send - Called with each JSON-RPC message to deliver
 * @returns {AcpHandler}
 */
export function createAcpHandler(options) {
	const { dispatchMessage, listTools, listSkills, executeTool, config = {}, send } = options;

	const maxConcurrent = config.maxConcurrentRequests ?? 5;
	const requestTimeoutMs = config.requestTimeoutMs ?? 120000;

	let activeRequests = 0;
	let initialized = false;
	let shuttingDown = false;

	/**
	 * Send a notification to the client.
	 * @param {string} method - Notification method.
	 * @param {Object} params - Notification params.
	 * @param {Function} [sendOverride] - Per-call sink override (HTTP transport).
	 */
	function notify(method, params, sendOverride) {
		if (!shuttingDown) {
			(sendOverride ?? send)(buildNotification(method, params));
		}
	}

	/** Handle the initialize request. */
	function handleInitialize(_params) {
		initialized = true;
		const capabilities = {
			protocolVersion: "1.0",
			agentName: "madz",
			agentVersion: "1.0.0",
			capabilities: {
				streaming: true,
				tools: Boolean(listTools),
				skills: Boolean(listSkills) && config.exposeSkills !== false,
				slashCommands: config.exposeSlashCommands !== false,
				memory: config.loadMemory !== false,
			},
		};
		return capabilities;
	}

	/** Handle a new session request. */
	function handleNewSession(_params) {
		return {
			sessionId: generateSessionId(),
			status: "active",
		};
	}

	/**
	 * Handle a message request — dispatches to the orchestrator.
	 * @param {Object} params - Message params (sessionId, content).
	 * @param {Function} [sendOverride] - Per-call sink override (HTTP transport).
	 */
	async function handleMessage(params, sendOverride) {
		const { sessionId, content } = params || {};
		if (!content) {
			throw new Error("Missing 'content' in message params");
		}

		const chunks = [];
		const callback = (chunk) => {
			if (chunk.type === "message" && chunk.text) {
				chunks.push(chunk.text);
				notify(
					AcpNotifications.STREAM_CHUNK,
					{
						sessionId,
						text: chunk.text,
					},
					sendOverride,
				);
			} else if (chunk.type === "tool_use") {
				notify(
					AcpNotifications.TOOL_USE,
					{
						sessionId,
						tool: chunk.name,
						status: "started",
					},
					sendOverride,
				);
			}
		};

		const result = await dispatchMessage(content, callback);
		return {
			sessionId,
			content: result.content || chunks.join(""),
			interrupted: result.interrupted || false,
		};
	}

	/** Handle a tools/list request. */
	function handleListTools() {
		if (!listTools) return { tools: [] };
		return { tools: listTools() };
	}

	/** Handle a skills/list request. */
	function handleListSkills() {
		if (!listSkills || config.exposeSkills === false) return { skills: [] };
		return { skills: listSkills() };
	}

	/** Handle a tools/execute request. */
	async function handleExecuteTool(params) {
		if (!executeTool) {
			throw new Error("Tool execution not available");
		}
		const { name, args } = params || {};
		if (!name) throw new Error("Missing 'name' in tool execute params");
		return await executeTool(name, args || {});
	}

	/** Handle a cancel request. */
	function handleCancel(params) {
		// Cancellation is advisory — the orchestrator checks the signal.
		return { cancelled: true, sessionId: params?.sessionId };
	}

	/** Handle shutdown. */
	function handleShutdown() {
		shuttingDown = true;
		return { status: "shutdown" };
	}

	/**
	 * Dispatch a validated request to the appropriate handler.
	 * @param {Object} request - The validated JSON-RPC request.
	 * @param {Function} [sendOverride] - Per-call sink override (HTTP transport).
	 */
	async function dispatch(request, sendOverride) {
		const { id, method, params } = request;

		switch (method) {
			case AcpMethods.INITIALIZE:
				return buildResponse(id, handleInitialize(params));
			case AcpMethods.SHUTDOWN:
				return buildResponse(id, handleShutdown());
			case AcpMethods.NEW_SESSION:
				return buildResponse(id, handleNewSession(params));
			case AcpMethods.SEND_MESSAGE:
				return buildResponse(id, await handleMessage(params, sendOverride));
			case AcpMethods.LIST_TOOLS:
				return buildResponse(id, handleListTools());
			case AcpMethods.LIST_SKILLS:
				return buildResponse(id, handleListSkills());
			case AcpMethods.EXECUTE_TOOL:
				return buildResponse(id, await handleExecuteTool(params));
			case AcpMethods.CANCEL:
				return buildResponse(id, handleCancel(params));
			default:
				return buildErrorResponse(id, ErrorCodes.METHOD_NOT_FOUND, `Unknown method: ${method}`);
		}
	}

	/**
	 * Process one parsed JSON-RPC message.
	 *
	 * Applies validation, the concurrency limit, the initialize gate, and the
	 * request timeout, then delivers the response (if any) through the sink.
	 * Client notifications produce no response.
	 *
	 * @param {unknown} raw - Parsed JSON value (already JSON.parse'd)
	 * @param {Function} [sendOverride] - Per-call sink override (the HTTP transport
	 *   shares one handler across requests but needs a per-request sink).
	 * @returns {Promise<void>}
	 */
	async function processMessage(raw, sendOverride) {
		const emit = sendOverride ?? send;
		const { valid, message, error } = validateMessage(raw);
		if (!valid) {
			emit(buildErrorResponse(raw?.id ?? null, ErrorCodes.INVALID_REQUEST, error));
			return;
		}

		// Notifications don't get responses
		if (!("id" in message)) {
			return; // Notifications are fire-and-forget from client
		}

		// Rate limiting
		if (activeRequests >= maxConcurrent) {
			emit(buildErrorResponse(message.id, ErrorCodes.RATE_LIMITED, "Too many concurrent requests"));
			return;
		}

		// Require initialization before other methods
		if (!initialized && message.method !== AcpMethods.INITIALIZE) {
			emit(buildErrorResponse(message.id, ErrorCodes.INVALID_REQUEST, "Server not initialized"));
			return;
		}

		activeRequests++;
		try {
			const timeoutPromise = new Promise((_, reject) =>
				setTimeout(() => reject(new Error("Request timeout")), requestTimeoutMs).unref(),
			);
			const response = await Promise.race([dispatch(message, emit), timeoutPromise]);
			emit(response);
		} catch (err) {
			const code =
				err.message === "Request timeout" ? ErrorCodes.TIMEOUT : ErrorCodes.INTERNAL_ERROR;
			emit(buildErrorResponse(message.id, code, err.message));
		} finally {
			activeRequests--;
		}
	}

	return {
		processMessage,
		notify,
		get initialized() {
			return initialized;
		},
		get shuttingDown() {
			return shuttingDown;
		},
		set shuttingDown(value) {
			shuttingDown = Boolean(value);
		},
	};
}

// ---------------------------------------------------------------------------
// HTTP transport — woodland route family
// ---------------------------------------------------------------------------

/**
 * Write an SSE frame to the response.
 * @param {import("node:http").ServerResponse} res - The response.
 * @param {string} event - The SSE event name.
 * @param {object} data - The JSON-serializable payload.
 * @returns {void}
 */
function writeSseFrame(res, event, data) {
	if (res.writableEnded || res.destroyed) return;
	res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

/**
 * Build the ACP HTTP route handlers.
 *
 * The returned functions are registered individually on the woodland app by the
 * caller. `parseBody` is body-parser's json middleware: it buffers the stream,
 * enforces the size cap, rejects non-JSON content types, parses, and assigns
 * `req.body` before calling `next()`, so the handler reads `req.body`
 * synchronously.
 *
 * One ACP handler is shared across all requests (the initialize gate and the
 * concurrency counter live in handler state); only the response sink is
 * per-request.
 *
 * @param {Object} options
 * @param {Function} options.dispatchMessage - Async handler for agent messages
 * @param {Function} [options.listTools] - Returns available tools
 * @param {Function} [options.listSkills] - Returns available skills
 * @param {Function} [options.executeTool] - Execute a tool by name
 * @param {Object} [options.config] - The `acp` config section (auth, etc.)
 * @returns {{parseBody: Function, handleAcp: Function}}
 */
export function createAcpContext({
	dispatchMessage,
	listTools,
	listSkills,
	executeTool,
	config = {},
}) {
	const auth = createAuthMiddleware(config.auth || {});
	if (!auth.configured) {
		logger.warn(
			"[acp] HTTP route family has no auth configured — requests pass through unauthenticated. " +
				"Set acp.auth.apiKey/apiKeys/jwtSecret; the webRelay bind address limits exposure.",
		);
	}

	// One handler shared across requests: the initialize gate and the
	// concurrency counter live in handler state, so a per-request handler would
	// reset `initialized` on every call and reject session/message with
	// "Server not initialized".
	const handler = createAcpHandler({
		dispatchMessage,
		listTools,
		listSkills,
		executeTool,
		config,
		send: () => {},
	});

	// body-parser: buffers the stream, enforces the size cap, rejects non-JSON
	// content types, parses, and assigns req.body before next().
	const parseBody = jsonBody({ limit: config.maxBodySize ?? 1048576, type: "application/json" });

	/**
	 * POST /acp — the ACP JSON-RPC endpoint.
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {Promise<void>}
	 */
	async function handleAcp(req, res) {
		const authResult = await auth.authenticate(req.headers.authorization);
		if (!authResult.ok) {
			res.status(401).json({ error: "Unauthorized" });
			return;
		}

		const body = req.body;
		if (body === undefined || body === null) {
			res.status(400).json(buildErrorResponse(null, ErrorCodes.PARSE_ERROR, "Invalid JSON body"));
			return;
		}

		// Streaming methods deliver notifications as SSE frames on the same
		// request; everything else gets a plain JSON-RPC response.
		const isStreaming = body?.method === AcpMethods.SEND_MESSAGE;
		if (isStreaming) {
			res.writeHead(200, {
				"Content-Type": "text/event-stream",
				"Cache-Control": "no-cache",
				Connection: "keep-alive",
			});
		}

		// The sink routes notifications to SSE frames and the terminal response
		// to a closing frame; for non-streaming methods the response is collected
		// and sent as JSON. A client disconnect mid-stream is absorbed by the
		// writableEnded/destroyed guards in writeSseFrame.
		let jsonResponse = null;
		const send = (msg) => {
			if (!isStreaming) {
				jsonResponse = msg;
				return;
			}
			if (msg.method) {
				writeSseFrame(res, "acp/notification", msg);
			} else {
				writeSseFrame(res, "acp/response", msg);
				res.end();
			}
		};

		try {
			await handler.processMessage(body, send);
			if (!isStreaming && jsonResponse) {
				res.status(200).json(jsonResponse);
			} else if (isStreaming && !res.writableEnded) {
				// No response was emitted (e.g. rate-limited before dispatch
				// still emits one; this guards the notification-only path).
				res.end();
			}
		} catch (err) {
			logger.error(`[acp] Unhandled error in HTTP route family: ${err.message}`);
			if (!res.writableEnded) {
				res
					.status(500)
					.json(buildErrorResponse(null, ErrorCodes.INTERNAL_ERROR, "Internal server error"));
			}
		}
	}

	return { parseBody, handleAcp };
}

/** Generate a unique session ID. */
function generateSessionId() {
	return `acp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
