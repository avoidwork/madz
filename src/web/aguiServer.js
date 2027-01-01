/**
 * AG-UI Protocol Routes
 *
 * Registers the AG-UI route family as discrete woodland routes on the
 * consolidated web server. AG-UI clients connect to `POST /agui` with a JSON
 * body containing the user message, and receive a stream of typed AG-UI
 * events over Server-Sent Events until the run completes.
 *
 * The routes integrate with madz's existing agent infrastructure:
 * - Uses the same LangGraph agent and checkpointer
 * - Maps stream events via `aguiMapper.js`
 *
 * CORS is not handled here: woodland owns the Origin allowlist
 * (`woodland({ origins })`), the Access-Control-* headers, and the preflight
 * reply. These handlers only produce the response body.
 *
 * @see https://github.com/ag-ui-protocol/ag-ui
 */

import { createAguiMapper } from "./aguiMapper.js";
import { createLangGraphStreamMapper } from "./langGraphStream.js";
import { logger } from "../shared/logger.js";

/**
 * Parse the request body as JSON.
 *
 * woodland does not parse request bodies (`req.body` is left empty), so the
 * body is read here.
 * @param {import("node:http").IncomingMessage} req - The request.
 * @returns {Promise<Object>} The parsed body.
 */
function parseBody(req) {
	return new Promise((resolve, reject) => {
		const chunks = [];
		req.on("data", (chunk) => chunks.push(chunk));
		req.on("end", () => {
			try {
				resolve(JSON.parse(Buffer.concat(chunks).toString()));
			} catch (err) {
				reject(new Error(`Invalid JSON body: ${err.message}`));
			}
		});
		req.on("error", reject);
	});
}

/**
 * Write an SSE event to the response.
 * @param {import("node:http").ServerResponse} res - The response.
 * @param {Object} event - The AG-UI event.
 */
function writeSSE(res, event) {
	res.write(`data: ${JSON.stringify(event)}\n\n`);
}

/**
 * Write the SSE response headers.
 * @param {import("node:http").ServerResponse} res - The response.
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
 * Register the AG-UI routes on a woodland app.
 *
 * Three discrete routes: `GET /agui/health`, `POST /agui`, and
 * `POST /agui/stream`. Call only when `webRelay.agui.enabled` is true.
 *
 * @param {Object} app - The woodland application instance.
 * @param {Object} options
 * @param {Object} [options.config] - The AG-UI config section (`config.webRelay.agui`).
 * @param {Function} options.dispatchProvider - The agent dispatch function.
 * @param {Function} [options.resumeProvider] - The agent resume function.
 * @param {Function} [options.getState] - Function to get current agent state.
 * @returns {void}
 */
export function registerAguiRoutes(app, { config, dispatchProvider, resumeProvider, getState }) {
	const aguiConfig = config || {};
	const maxConnections = aguiConfig.maxConnections || 10;
	const streamEnabled = aguiConfig.streamEnabled !== false;
	let activeConnections = 0;

	/**
	 * Read and validate the request body, replying with an error when either
	 * step fails.
	 * @param {import("node:http").IncomingMessage} req - The request.
	 * @param {import("node:http").ServerResponse} res - The response.
	 * @returns {Promise<Object|null>} The parsed body, or null when already answered.
	 */
	async function readValidatedBody(req, res) {
		let body;
		try {
			body = await parseBody(req);
		} catch (err) {
			res.status(400).json({ error: err.message });
			return null;
		}
		const invalid = validateBody(body);
		if (invalid) {
			res.status(400).json({ error: invalid });
			return null;
		}
		return body;
	}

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

	// Health check
	app.get("/agui/health", (req, res) => {
		res.status(200).json({ status: "ok", activeConnections });
	});

	// Main AG-UI endpoint — streams typed AG-UI events
	app.post("/agui", async (req, res) => {
		if (activeConnections >= maxConnections) {
			res.status(429).json({ error: "Too many active connections" });
			return;
		}

		const body = await readValidatedBody(req, res);
		if (!body) return;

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
	});

	// LangGraph-protocol stream channel (useStream clients)
	app.post("/agui/stream", async (req, res) => {
		if (!streamEnabled) {
			res.status(404).json({ error: "Not found" });
			return;
		}
		if (activeConnections >= maxConnections) {
			res.status(429).json({ error: "Too many active connections" });
			return;
		}

		const body = await readValidatedBody(req, res);
		if (!body) return;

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
	});
}
