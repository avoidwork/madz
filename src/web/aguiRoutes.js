/**
 * AG-UI Protocol Routes
 *
 * Discrete woodland route handlers for the AG-UI route family. AG-UI clients
 * connect to `POST /agui` with a JSON body containing the user message, and
 * receive a stream of typed AG-UI events over Server-Sent Events until the run
 * completes.
 *
 * These are plain handler functions — they are registered on the woodland app
 * by the caller (index.js), not by a register-everything factory. State that
 * must be shared across the family's handlers (the active-connection counter)
 * lives in `createAguiContext`, which the caller builds once.
 *
 * CORS is not handled here: woodland owns the Origin allowlist
 * (`woodland({ origins })`), the Access-Control-* headers, and the preflight
 * reply. These handlers only produce the response body.
 *
 * @see https://github.com/ag-ui-protocol/ag-ui
 */

import { json as jsonBody } from "body-parser";
import { createAguiMapper } from "./aguiMapper.js";
import { createLangGraphStreamMapper } from "./langGraphStream.js";
import { logger } from "../shared/logger.js";

/**
 * Write an SSE event to the response.
 * @param {import("node:http").ServerResponse} res - The response.
 * @param {Object} event - The AG-UI event.
 * @returns {void}
 */
function writeSSE(res, event) {
	res.write(`data: ${JSON.stringify(event)}\n\n`);
}

/**
 * Write the SSE response headers.
 * @param {import("node:http").ServerResponse} res - The response.
 * @returns {void}
 */
function writeSSEHeaders(res) {
	res.writeHead(200, {
		"Content-Type": "text/event-stream",
		"Cache-Control": "no-cache",
		Connection: "keep-alive",
	});
}

/**
 * Validate an AG-UI request body.
 * @param {Object} body - The parsed request body.
 * @returns {string|null} An error message, or null when the body is valid.
 */
function validateBody(body) {
	if (!body.message && !body.resume) return "Missing 'message' or 'resume' field";
	return null;
}

/**
 * Build the shared context for the AG-UI route family.
 *
 * The active-connection counter is per-server, not per-route, so it is created
 * once and closed over by the handlers below.
 *
 * @param {Object} options
 * @param {Object} [options.config] - The AG-UI config section (`config.webRelay.agui`).
 * @param {Function} options.dispatchProvider - The agent dispatch function.
 * @param {Function} [options.resumeProvider] - The agent resume function.
 * @param {Function} [options.getState] - Function to get current agent state.
 * @returns {{
 *   parseBody: Function,
 *   handleHealth: Function,
 *   handleAgui: Function,
 *   handleStream: Function,
 * }} The route handlers, ready to register on a woodland app.
 */
export function createAguiContext({ config, dispatchProvider, resumeProvider, getState }) {
	const aguiConfig = config || {};
	const maxConnections = aguiConfig.maxConnections || 10;
	const streamEnabled = aguiConfig.streamEnabled !== false;
	let activeConnections = 0;

	// body-parser: buffers the stream, enforces the size cap, parses JSON, and
	// assigns req.body before calling next(). Handlers read req.body synchronously.
	const parseBody = jsonBody({ limit: "1mb", type: "application/json" });

	/**
	 * Read the current agent state, tolerating an unavailable store.
	 * @returns {Promise<Object|null>} The state, or null.
	 */
	async function safeState() {
		if (!getState) return null;
		try {
			return await getState();
		} catch {
			return null;
		}
	}

	/**
	 * GET /agui/health — liveness and current connection count.
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {void}
	 */
	function handleHealth(req, res) {
		res.status(200).json({ status: "ok", activeConnections });
	}

	/**
	 * POST /agui — streams typed AG-UI events.
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {Promise<void>}
	 */
	async function handleAgui(req, res) {
		if (activeConnections >= maxConnections) {
			res.status(429).json({ error: "Too many active connections" });
			return;
		}

		const body = req.body;
		const invalid = validateBody(body);
		if (invalid) {
			res.status(400).json({ error: invalid });
			return;
		}

		writeSSEHeaders(res);
		activeConnections++;
		const mapper = createAguiMapper({
			threadId: body.threadId,
			runId: body.runId,
		});

		try {
			const startEvent = mapper.emitRunStarted();
			if (startEvent) writeSSE(res, startEvent);

			const state = await safeState();
			if (state) writeSSE(res, mapper.emitStateSnapshot(state));

			const streamingCallback = (chunk) => {
				for (const event of mapper.mapEvent(chunk)) {
					writeSSE(res, event);
				}
			};

			const response = body.resume
				? await resumeProvider(body.resume, streamingCallback)
				: await dispatchProvider(body.message, null, streamingCallback);

			for (const event of mapper.flush()) {
				writeSSE(res, event);
			}

			const delta = await safeState();
			if (delta) writeSSE(res, mapper.emitStateDelta(delta));

			writeSSE(
				res,
				mapper.emitRunFinished({
					content: response.content,
					interrupted: response.interrupted,
				}),
			);
		} catch (err) {
			logger.error(`[agui] Run error: ${err.message}`);
			writeSSE(res, mapper.emitRunError(err.message));
		} finally {
			activeConnections--;
			res.end();
		}
	}

	/**
	 * POST /agui/stream — LangGraph-protocol stream channel (useStream clients).
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {Promise<void>}
	 */
	async function handleStream(req, res) {
		if (!streamEnabled) {
			res.status(404).json({ error: "Not found" });
			return;
		}
		if (activeConnections >= maxConnections) {
			res.status(429).json({ error: "Too many active connections" });
			return;
		}

		const body = req.body;
		const invalid = validateBody(body);
		if (invalid) {
			res.status(400).json({ error: invalid });
			return;
		}

		writeSSEHeaders(res);
		activeConnections++;
		let closed = false;
		res.on("close", () => {
			closed = true;
		});

		/** Monotonic SSE event id for reconnection/dedupe. */
		let eventId = 0;
		/**
		 * Write a LangGraph stream part as an SSE frame with a monotonic id.
		 * @param {Object} part - The stream part.
		 * @returns {void}
		 */
		const writePart = (part) => {
			if (closed) return;
			eventId += 1;
			res.write(`id: ${eventId}\ndata: ${JSON.stringify(part)}\n\n`);
		};

		const mapper = createLangGraphStreamMapper({
			threadId: body.threadId,
			runId: body.runId,
		});

		try {
			const meta = mapper.emitMetadata();
			if (meta) writePart(meta);

			const state = await safeState();
			if (state && !closed) writePart(mapper.emitValues(state));

			const streamingCallback = (chunk) => {
				for (const part of mapper.mapEvent(chunk)) {
					writePart(part);
				}
			};

			const response = body.resume
				? await resumeProvider(body.resume, streamingCallback)
				: await dispatchProvider(body.message, null, streamingCallback);

			const delta = await safeState();
			if (delta && !closed) writePart(mapper.emitUpdates(delta));

			writePart(
				mapper.emitEnd({
					content: response.content,
					interrupted: response.interrupted,
				}),
			);
		} catch (err) {
			logger.error(`[agui] Stream error: ${err.message}`);
			writePart(mapper.emitError(err.message));
		} finally {
			activeConnections--;
			res.end();
		}
	}

	return { parseBody, handleHealth, handleAgui, handleStream };
}
