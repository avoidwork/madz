import { describe, it } from "node:test";
import assert from "node:assert";
import { WebSocket, WebSocketServer } from "ws";
import { startEngineTransport } from "../../../index.js";

/**
 * Build a minimal stub engine capability object.
 * @returns {Object} The stub engine
 */
function makeStubEngine() {
	return {
		dispatch: async (message) => ({ content: `echo: ${message}` }),
		abort: () => ({ aborted: false }),
	};
}

/**
 * Build an engine config section for the transport.
 * @param {Object} [overrides] - Field overrides
 * @returns {Object} The engine config section
 */
function makeEngineConfig(overrides = {}) {
	return {
		enabled: true,
		host: "127.0.0.1",
		port: 0,
		allowedOrigins: ["http://localhost:3001"],
		maxSessions: 5,
		idleTimeoutMs: 5000,
		...overrides,
	};
}

describe("engine transport startup wiring", () => {
	it("starts the transport when the engine section is enabled", async () => {
		const transport = await startEngineTransport({
			config: { engine: makeEngineConfig() },
			engine: makeStubEngine(),
		});
		assert.ok(transport, "expected a transport handle");
		assert.strictEqual(typeof transport.stop, "function");
		await transport.stop();
	});

	it("does not start the transport when the engine section is disabled", async () => {
		const transport = await startEngineTransport({
			config: { engine: makeEngineConfig({ enabled: false }) },
			engine: makeStubEngine(),
		});
		assert.strictEqual(transport, null);
	});

	it("does not start the transport when the engine section is absent", async () => {
		const transport = await startEngineTransport({
			config: {},
			engine: makeStubEngine(),
		});
		assert.strictEqual(transport, null);
	});

	it("returns null and does not throw when the port is already in use", async () => {
		// Occupy a port with a plain server, then try to bind the transport
		// to the same port.
		const blocker = new WebSocketServer({ host: "127.0.0.1", port: 0 });
		await new Promise((resolvePromise) => blocker.once("listening", resolvePromise));
		const { port } = blocker.address();
		const transport = await startEngineTransport({
			config: { engine: makeEngineConfig({ port }) },
			engine: makeStubEngine(),
		});
		assert.strictEqual(transport, null);
		await new Promise((resolvePromise) => blocker.close(resolvePromise));
	});

	it("stops the transport on shutdown so sockets close", async () => {
		const transport = await startEngineTransport({
			config: { engine: makeEngineConfig() },
			engine: makeStubEngine(),
		});
		assert.ok(transport);
		// stop() resolves and the underlying server is closed; a second stop
		// is a safe no-op (the transport handle tolerates it).
		await transport.stop();
		await transport.stop();
	});

	it("authenticates connections through the wired authenticate callback", async () => {
		process.env.AUTH_API_KEY = "startup-secret";
		try {
			const transport = await startEngineTransport({
				config: { engine: makeEngineConfig() },
				engine: makeStubEngine(),
			});
			assert.ok(transport);
			// The server binds on an OS-assigned port; discover it by
			// connecting with the allowed origin and a valid bearer token.
			// Port 0 means we cannot know the port, so instead verify the
			// auth path via a fixed-port run.
			await transport.stop();

			const blocker = new WebSocketServer({ host: "127.0.0.1", port: 0 });
			await new Promise((resolvePromise) => blocker.once("listening", resolvePromise));
			const { port } = blocker.address();
			await new Promise((resolvePromise) => blocker.close(resolvePromise));

			const authTransport = await startEngineTransport({
				config: { engine: makeEngineConfig({ port }) },
				engine: makeStubEngine(),
			});
			assert.ok(authTransport);

			const bad = new WebSocket(`ws://127.0.0.1:${port}`, {
				origin: "http://localhost:3001",
				headers: { authorization: "Bearer wrong" },
			});
			const badCode = await new Promise((resolvePromise) => bad.on("close", resolvePromise));
			assert.strictEqual(badCode, 1008);

			const ok = await new Promise((resolvePromise, rejectPromise) => {
				const ws = new WebSocket(`ws://127.0.0.1:${port}`, {
					origin: "http://localhost:3001",
					headers: { authorization: "Bearer startup-secret" },
				});
				ws.on("open", () => resolvePromise(ws));
				ws.on("error", rejectPromise);
			});
			ok.close();
			await authTransport.stop();
		} finally {
			delete process.env.AUTH_API_KEY;
		}
	});
});
