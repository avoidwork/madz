import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { WebSocket } from "ws";
import { createEngineTransport } from "../../../src/engine/transport.js";

/**
 * Build a stub engine capability object recording the calls it receives.
 * @returns {Object} The stub engine
 */
function makeStubEngine() {
	const calls = [];
	const stubState = { inFlight: false };
	return {
		calls,
		stubState,
		dispatch: async (message) => {
			calls.push({ method: "dispatch", message });
			return { content: `echo: ${message}` };
		},
		resume: async (answer) => {
			calls.push({ method: "resume", answer });
			return { content: "resumed" };
		},
		resetThreadState: async () => {
			calls.push({ method: "resetThreadState" });
		},
		abort: () => {
			calls.push({ method: "abort" });
			return { aborted: stubState.inFlight };
		},
		switchProvider: async (provider) => {
			calls.push({ method: "switchProvider", provider });
			return { provider, model: "m" };
		},
		listSessions: async () => {
			calls.push({ method: "listSessions" });
			return [{ sessionId: "s1", mtimeMs: 1 }];
		},
		getContextMessages: async () => {
			calls.push({ method: "getContextMessages" });
			return [];
		},
	};
}

/**
 * Open a WebSocket connection and resolve once it is open. The returned
 * handle exposes the socket, received messages, and a `closed` promise that
 * resolves with the close code — so callers can await either outcome instead
 * of racing a message listener against a close event.
 * @param {string} url - The server URL
 * @param {Object} [options] - ws options (headers, origin)
 * @returns {Promise<{ws: WebSocket, messages: Array, closed: Promise<number>}>}
 */
function connect(url, options = {}) {
	return new Promise((resolvePromise, rejectPromise) => {
		const ws = new WebSocket(url, { origin: options.origin, ...options });
		const messages = [];
		ws.on("message", (data) => messages.push(JSON.parse(data.toString())));
		const closed = new Promise((resolvePromise) => ws.on("close", resolvePromise));
		ws.on("error", rejectPromise);
		ws.on("open", () => resolvePromise({ ws, messages, closed }));
	});
}

describe("engine transport", () => {
	let engine;
	let transport;
	let port;

	before(async () => {
		engine = makeStubEngine();
		// Find a free port by letting the OS assign one.
		transport = createEngineTransport({
			engineConfig: {
				enabled: true,
				host: "127.0.0.1",
				port: 0,
				allowedOrigins: ["http://localhost:3001"],
				maxSessions: 2,
				idleTimeoutMs: 5000,
			},
			engine,
		});
		const server = await transport.start();
		port = server.address().port;
	});

	after(async () => {
		await transport.stop();
	});

	it("refuses a connection from a disallowed origin", async () => {
		const ws = new WebSocket(`ws://127.0.0.1:${port}`, { origin: "http://evil.example.com" });
		const code = await new Promise((resolvePromise) => ws.on("close", resolvePromise));
		assert.strictEqual(code, 1008);
	});

	it("refuses a connection with no origin", async () => {
		const ws = new WebSocket(`ws://127.0.0.1:${port}`);
		const code = await new Promise((resolvePromise) => ws.on("close", resolvePromise));
		assert.strictEqual(code, 1008);
	});

	it("accepts an allowed origin and routes a send command", async () => {
		const { ws } = await connect(`ws://127.0.0.1:${port}`, {
			origin: "http://localhost:3001",
		});
		ws.send(JSON.stringify({ type: "send", message: "hello" }));
		const result = await new Promise((resolvePromise) => {
			const check = (data) => {
				const parsed = JSON.parse(data.toString());
				if (parsed.type === "result") resolvePromise(parsed);
			};
			ws.on("message", check);
		});
		assert.strictEqual(result.result.content, "echo: hello");
		assert.strictEqual(engine.calls.at(-1).method, "dispatch");
		ws.close();
	});

	it("rejects an invalid command with a structured error", async () => {
		const { ws } = await connect(`ws://127.0.0.1:${port}`, {
			origin: "http://localhost:3001",
		});
		const error = await new Promise((resolvePromise) => {
			ws.on("message", (data) => {
				const parsed = JSON.parse(data.toString());
				if (parsed.type === "error") resolvePromise(parsed);
			});
			ws.send(JSON.stringify({ type: "notACommand" }));
		});
		assert.match(error.error, /Command rejected/);
		ws.close();
	});

	it("rejects malformed JSON with a structured error", async () => {
		const { ws } = await connect(`ws://127.0.0.1:${port}`, {
			origin: "http://localhost:3001",
		});
		const error = await new Promise((resolvePromise) => {
			ws.on("message", (data) => {
				const parsed = JSON.parse(data.toString());
				if (parsed.type === "error") resolvePromise(parsed);
			});
			ws.send("not json at all");
		});
		assert.match(error.error, /Invalid JSON/);
		ws.close();
	});

	it("routes listSessions and getContext commands", async () => {
		const { ws } = await connect(`ws://127.0.0.1:${port}`, {
			origin: "http://localhost:3001",
		});
		const results = [];
		ws.on("message", (data) => {
			const parsed = JSON.parse(data.toString());
			if (parsed.type === "result") results.push(parsed);
			if (results.length === 2) {
				ws.close();
			}
		});
		const done = new Promise((resolvePromise) => ws.on("close", resolvePromise));
		ws.send(JSON.stringify({ type: "listSessions" }));
		ws.send(JSON.stringify({ type: "getContext" }));
		await done;
		assert.strictEqual(results.length, 2);
		assert.deepStrictEqual(results[0].result, [{ sessionId: "s1", mtimeMs: 1 }]);
	});

	it("routes abort to engine.abort and returns the boolean result", async () => {
		const { ws } = await connect(`ws://127.0.0.1:${port}`, {
			origin: "http://localhost:3001",
		});
		// Idle case: no turn in flight, abort reports false.
		engine.stubState.inFlight = false;
		const idleResult = await new Promise((resolvePromise) => {
			ws.on("message", (data) => {
				const parsed = JSON.parse(data.toString());
				if (parsed.type === "result") resolvePromise(parsed);
			});
			ws.send(JSON.stringify({ type: "abort" }));
		});
		assert.deepStrictEqual(idleResult.result, { aborted: false });
		assert.strictEqual(engine.calls.at(-1).method, "abort");
		// Interrupted case: a turn is in flight, abort reports true.
		engine.stubState.inFlight = true;
		const liveResult = await new Promise((resolvePromise) => {
			ws.on("message", (data) => {
				const parsed = JSON.parse(data.toString());
				if (parsed.type === "result") resolvePromise(parsed);
			});
			ws.send(JSON.stringify({ type: "abort" }));
		});
		assert.deepStrictEqual(liveResult.result, { aborted: true });
		assert.strictEqual(engine.calls.at(-1).method, "abort");
		ws.close();
	});

	it("aborts the in-flight turn when a connection drops mid-turn", async () => {
		const { ws } = await connect(`ws://127.0.0.1:${port}`, {
			origin: "http://localhost:3001",
		});
		// Simulate a turn in flight, then drop the connection.
		engine.stubState.inFlight = true;
		const before = engine.calls.length;
		ws.close();
		await new Promise((resolvePromise) => ws.on("close", resolvePromise));
		// The close handler must invoke engine.abort() so the in-flight turn is
		// interrupted and the thread stays consistent for reconnection.
		assert.strictEqual(engine.calls.at(-1).method, "abort");
		assert.ok(engine.calls.length > before);
	});

	it("enforces the session limit", async () => {
		const first = await connect(`ws://127.0.0.1:${port}`, {
			origin: "http://localhost:3001",
		});
		const second = await connect(`ws://127.0.0.1:${port}`, {
			origin: "http://localhost:3001",
		});
		// maxSessions is 2; the third connection is refused.
		const third = new WebSocket(`ws://127.0.0.1:${port}`, { origin: "http://localhost:3001" });
		const code = await new Promise((resolvePromise) => third.on("close", resolvePromise));
		assert.strictEqual(code, 1013);
		first.ws.close();
		second.ws.close();
	});

	it("validates and transmits a conforming outbound stream event", async () => {
		const emittingEngine = {
			dispatch: async (message, callback) => {
				callback({ type: "message", text: `echo: ${message}` });
				return { content: `echo: ${message}` };
			},
			abort: () => ({ aborted: false }),
		};
		const emittingTransport = createEngineTransport({
			engineConfig: {
				enabled: true,
				host: "127.0.0.1",
				port: 0,
				allowedOrigins: ["http://localhost:3001"],
				maxSessions: 5,
				idleTimeoutMs: 5000,
			},
			engine: emittingEngine,
		});
		const server = await emittingTransport.start();
		const emittingPort = server.address().port;
		const { ws } = await connect(`ws://127.0.0.1:${emittingPort}`, {
			origin: "http://localhost:3001",
		});
		const streamed = new Promise((resolvePromise) => {
			ws.on("message", (data) => {
				const parsed = JSON.parse(data.toString());
				if (parsed.type === "message") resolvePromise(parsed);
			});
		});
		ws.send(JSON.stringify({ type: "send", message: "hello" }));
		const event = await streamed;
		assert.strictEqual(event.type, "message");
		assert.strictEqual(event.text, "echo: hello");
		ws.close();
		await emittingTransport.stop();
	});

	it("logs and does not transmit an outbound stream event that fails validation", async () => {
		const emittingEngine = {
			dispatch: async (message, callback) => {
				callback({ type: "mystery", text: "unknown" });
				return { content: `echo: ${message}` };
			},
			abort: () => ({ aborted: false }),
		};
		const emittingTransport = createEngineTransport({
			engineConfig: {
				enabled: true,
				host: "127.0.0.1",
				port: 0,
				allowedOrigins: ["http://localhost:3001"],
				maxSessions: 5,
				idleTimeoutMs: 5000,
			},
			engine: emittingEngine,
		});
		const server = await emittingTransport.start();
		const emittingPort = server.address().port;
		const { ws } = await connect(`ws://127.0.0.1:${emittingPort}`, {
			origin: "http://localhost:3001",
		});
		const received = [];
		ws.on("message", (data) => received.push(JSON.parse(data.toString())));
		ws.send(JSON.stringify({ type: "send", message: "hello" }));
		// Wait for the result frame, which arrives after the (rejected) stream event.
		await new Promise((resolvePromise) => {
			const check = (data) => {
				const parsed = JSON.parse(data.toString());
				if (parsed.type === "result") resolvePromise(parsed);
			};
			ws.on("message", check);
		});
		// The invalid "mystery" event must not have been transmitted.
		assert.ok(!received.some((m) => m.type === "mystery"));
		ws.close();
		await emittingTransport.stop();
	});

	it("closes an idle connection with code 1001 after the idle timeout", async () => {
		// Use a short idle timeout so the test completes quickly.
		const idleTransport = createEngineTransport({
			engineConfig: {
				enabled: true,
				host: "127.0.0.1",
				port: 0,
				allowedOrigins: ["http://localhost:3001"],
				maxSessions: 5,
				idleTimeoutMs: 50,
			},
			engine: makeStubEngine(),
		});
		const server = await idleTransport.start();
		const idlePort = server.address().port;
		const { ws, closed } = await connect(`ws://127.0.0.1:${idlePort}`, {
			origin: "http://localhost:3001",
		});
		// No activity: the idle timer must fire and close the socket with 1001.
		const code = await closed;
		assert.strictEqual(code, 1001);
		ws.close();
		await idleTransport.stop();
	});

	it("resets the idle timer on activity so an active connection is not closed", async () => {
		const idleTransport = createEngineTransport({
			engineConfig: {
				enabled: true,
				host: "127.0.0.1",
				port: 0,
				allowedOrigins: ["http://localhost:3001"],
				maxSessions: 5,
				idleTimeoutMs: 100,
			},
			engine: makeStubEngine(),
		});
		const server = await idleTransport.start();
		const idlePort = server.address().port;
		const { ws } = await connect(`ws://127.0.0.1:${idlePort}`, {
			origin: "http://localhost:3001",
		});
		// Send activity every 50ms (well within the 100ms idle window) so the
		// connection stays open past the idle window. The periodic messages reset
		// the idle timer, so the connection must not be closed by the timeout.
		const interval = setInterval(() => {
			if (ws.readyState === ws.OPEN) {
				ws.send(JSON.stringify({ type: "send", message: "keepalive" }));
			}
		}, 50);
		// Wait past the idle window; the connection should still be open because
		// the periodic activity resets the idle timer.
		await new Promise((resolvePromise) => setTimeout(resolvePromise, 250));
		clearInterval(interval);
		assert.strictEqual(ws.readyState, ws.OPEN);
		ws.close();
		await idleTransport.stop();
	});

	it("authenticates connections when an authenticate function is provided", async () => {
		const authTransport = createEngineTransport({
			engineConfig: {
				enabled: true,
				host: "127.0.0.1",
				port: 0,
				allowedOrigins: ["http://localhost:3001"],
				maxSessions: 5,
				idleTimeoutMs: 5000,
			},
			engine: makeStubEngine(),
			authenticate: async (headers) => headers.authorization === "Bearer good",
		});
		const server = await authTransport.start();
		const authPort = server.address().port;

		const bad = new WebSocket(`ws://127.0.0.1:${authPort}`, {
			origin: "http://localhost:3001",
			headers: { authorization: "Bearer bad" },
		});
		const badCode = await new Promise((resolvePromise) => bad.on("close", resolvePromise));
		assert.strictEqual(badCode, 1008);

		const ok = await connect(`ws://127.0.0.1:${authPort}`, {
			origin: "http://localhost:3001",
			headers: { authorization: "Bearer good" },
		});
		ok.ws.close();
		await authTransport.stop();
	});
});
