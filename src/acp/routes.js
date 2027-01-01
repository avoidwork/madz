/**
 * ACP Routes
 *
 * The discrete woodland route handler for the ACP route family —
 * `POST /acp`, the ACP JSON-RPC endpoint.
 *
 * This is a plain handler function — it is registered on the woodland app by
 * the caller (index.js), not by a register-everything factory. State that must
 * be shared across requests (the initialize gate and the concurrency counter
 * live in the ACP handler) is built once in `createAcpContext`.
 *
 * CORS is not handled here: woodland owns the Origin allowlist
 * (`woodland({ origins })`), the Access-Control-* headers, and the preflight
 * reply. This handler only produces the response body.
 *
 * @see {@link src/acp/protocol.js}
 */

import { json as jsonBody } from "body-parser";
import { createAcpHandler } from "./server.js";
import { createAuthMiddleware } from "../agentProtocol/auth.js";
import { buildErrorResponse, AcpMethods, ErrorCodes } from "./protocol.js";
import { logger } from "../shared/logger.js";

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
 * Build the ACP route handler.
 *
 * The returned functions are registered individually on the woodland app by
 * the caller. `parseBody` is body-parser's json middleware: it buffers the
 * stream, enforces the size cap, rejects non-JSON content types, parses, and
 * assigns `req.body` before calling `next()`, so the handler reads `req.body`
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
