import { createInterface } from "node:readline";
import {
	validateMessage,
	buildResponse,
	buildErrorResponse,
	buildNotification,
	AcpMethods,
	AcpNotifications,
	ErrorCodes,
} from "./protocol.js";
import { logger } from "../shared/logger.js";

// ---------------------------------------------------------------------------
// ACP Server — JSON-RPC 2.0 over stdio
// ---------------------------------------------------------------------------
// Exposes the madz orchestrator to IDEs via the Agent Client Protocol.
// Reads newline-delimited JSON-RPC from stdin, dispatches to the request
// handler, and writes responses/notifications to stdout.

/**
 * Create an ACP server instance.
 * @param {Object} options
 * @param {Function} options.dispatchMessage - Async handler for agent messages
 * @param {Function} [options.listTools] - Returns available tools
 * @param {Function} [options.listSkills] - Returns available skills
 * @param {Function} [options.executeTool] - Execute a tool by name
 * @param {Object} [options.config] - ACP config section
 * @param {import("node:stream").Readable} [options.input] - Input stream (default: stdin)
 * @param {import("node:stream").Writable} [options.output] - Output stream (default: stdout)
 * @returns {AcpServer}
 */
export function createAcpServer(options) {
	const {
		dispatchMessage,
		listTools,
		listSkills,
		executeTool,
		config = {},
		input = process.stdin,
		output = process.stdout,
	} = options;

	const maxConcurrent = config.maxConcurrentRequests ?? 5;
	const requestTimeoutMs = config.requestTimeoutMs ?? 120000;

	let activeRequests = 0;
	let initialized = false;
	let shuttingDown = false;
	let rl = null;

	/** Write a JSON-RPC message to the output stream. */
	function send(msg) {
		output.write(JSON.stringify(msg) + "\n");
	}

	/** Send a notification to the client. */
	function notify(method, params) {
		if (!shuttingDown) {
			send(buildNotification(method, params));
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

	/** Handle a message request — dispatches to the orchestrator. */
	async function handleMessage(params) {
		const { sessionId, content } = params || {};
		if (!content) {
			throw new Error("Missing 'content' in message params");
		}

		const chunks = [];
		const callback = (chunk) => {
			if (chunk.type === "message" && chunk.text) {
				chunks.push(chunk.text);
				notify(AcpNotifications.STREAM_CHUNK, {
					sessionId,
					text: chunk.text,
				});
			} else if (chunk.type === "tool_use") {
				notify(AcpNotifications.TOOL_USE, {
					sessionId,
					tool: chunk.name,
					status: "started",
				});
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

	/** Dispatch a validated request to the appropriate handler. */
	async function dispatch(request) {
		const { id, method, params } = request;

		switch (method) {
			case AcpMethods.INITIALIZE:
				return buildResponse(id, handleInitialize(params));
			case AcpMethods.SHUTDOWN:
				return buildResponse(id, handleShutdown());
			case AcpMethods.NEW_SESSION:
				return buildResponse(id, handleNewSession(params));
			case AcpMethods.SEND_MESSAGE:
				return buildResponse(id, await handleMessage(params));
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

	/** Process a single line from stdin. */
	async function processLine(line) {
		if (!line.trim()) return;

		let raw;
		try {
			raw = JSON.parse(line);
		} catch {
			send(buildErrorResponse(null, ErrorCodes.PARSE_ERROR, "Invalid JSON"));
			return;
		}

		const { valid, message, error } = validateMessage(raw);
		if (!valid) {
			send(buildErrorResponse(raw?.id ?? null, ErrorCodes.INVALID_REQUEST, error));
			return;
		}

		// Notifications don't get responses
		if (!("id" in message)) {
			return; // Notifications are fire-and-forget from client
		}

		// Rate limiting
		if (activeRequests >= maxConcurrent) {
			send(buildErrorResponse(message.id, ErrorCodes.RATE_LIMITED, "Too many concurrent requests"));
			return;
		}

		// Require initialization before other methods
		if (!initialized && message.method !== AcpMethods.INITIALIZE) {
			send(buildErrorResponse(message.id, ErrorCodes.INVALID_REQUEST, "Server not initialized"));
			return;
		}

		activeRequests++;
		try {
			const timeoutPromise = new Promise((_, reject) =>
				setTimeout(() => reject(new Error("Request timeout")), requestTimeoutMs),
			);
			const response = await Promise.race([dispatch(message), timeoutPromise]);
			send(response);
		} catch (err) {
			const code =
				err.message === "Request timeout" ? ErrorCodes.TIMEOUT : ErrorCodes.INTERNAL_ERROR;
			send(buildErrorResponse(message.id, code, err.message));
		} finally {
			activeRequests--;
		}
	}

	/** Start the server — begin reading from input. */
	function start() {
		rl = createInterface({ input, terminal: false });
		rl.on("line", (line) => {
			processLine(line).catch((err) => {
				logger.error(`[acp] Unhandled error in processLine: ${err.message}`);
			});
		});
		rl.on("close", () => {
			shuttingDown = true;
		});
	}

	/** Stop the server. */
	function stop() {
		shuttingDown = true;
		if (rl) {
			rl.close();
			rl = null;
		}
	}

	return {
		start,
		stop,
		processLine,
		get initialized() {
			return initialized;
		},
	};
}

/** Generate a unique session ID. */
function generateSessionId() {
	return `acp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
