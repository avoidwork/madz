import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { createServer } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import { sandboxBus, FILE_EVENTS, emitFileEvent } from "../../../src/web/sandboxEvents.js";

describe("sandboxWebSocket", () => {
	let server;
	let wss;
	let port;
	const allowedOrigins = ["http://localhost:3000"];

	beforeEach(async () => {
		server = createServer();
		wss = new WebSocketServer({ noServer: true });

		server.on("upgrade", (req, socket, head) => {
			const pathname = req.url?.split("?")[0] ?? "";
			if (pathname !== "/ws/sandbox") {
				socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
				socket.destroy();
				return;
			}
			const origin = req.headers.origin;
			if (!allowedOrigins.includes(origin)) {
				socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
				socket.destroy();
				return;
			}
			wss.handleUpgrade(req, socket, head, (ws) => {
				wss.emit("connection", ws, req);
			});
		});

		const clients = new Set();
		wss.on("connection", (ws) => {
			clients.add(ws);
			ws.on("close", () => clients.delete(ws));
		});

		// Broadcast events
		const broadcast = (event) => {
			const payload = JSON.stringify(event);
			for (const client of clients) {
				if (client.readyState === 1) client.send(payload);
			}
		};
		for (const eventType of Object.values(FILE_EVENTS)) {
			sandboxBus.on(eventType, broadcast);
		}

		await new Promise((resolve) => {
			server.listen(0, "127.0.0.1", () => {
				port = server.address().port;
				resolve();
			});
		});
	});

	afterEach(async () => {
		for (const eventType of Object.values(FILE_EVENTS)) {
			sandboxBus.removeAllListeners(eventType);
		}
		wss.close();
		await new Promise((resolve) => server.close(resolve));
	});

	it("accepts WebSocket connection with valid origin", async () => {
		const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/sandbox`, {
			headers: { Origin: "http://localhost:3000" },
		});

		await new Promise((resolve, reject) => {
			ws.on("open", resolve);
			ws.on("error", reject);
		});

		assert.strictEqual(ws.readyState, 1);
		ws.close();
	});

	it("rejects WebSocket connection with invalid origin", async () => {
		const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/sandbox`, {
			headers: { Origin: "http://evil.com" },
		});

		await new Promise((resolve) => {
			ws.on("open", () => resolve("opened"));
			ws.on("error", () => resolve("error"));
			ws.on("close", () => resolve("closed"));
		}).then((result) => {
			assert.notStrictEqual(result, "opened");
		});
	});

	it("broadcasts file events to connected clients", async () => {
		const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/sandbox`, {
			headers: { Origin: "http://localhost:3000" },
		});

		await new Promise((resolve) => {
			ws.on("open", resolve);
		});

		const messagePromise = new Promise((resolve) => {
			ws.on("message", (data) => resolve(JSON.parse(data.toString())));
		});

		emitFileEvent(FILE_EVENTS.WRITE, "src/test.js");

		const event = await messagePromise;
		assert.strictEqual(event.type, "file:write");
		assert.strictEqual(event.path, "src/test.js");
		assert.strictEqual(typeof event.timestamp, "number");

		ws.close();
	});

	it("rejects connections to non-sandbox paths", async () => {
		const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/other`, {
			headers: { Origin: "http://localhost:3000" },
		});

		const result = await new Promise((resolve) => {
			ws.on("open", () => resolve("opened"));
			ws.on("error", () => resolve("error"));
			ws.on("close", () => resolve("closed"));
		});

		assert.notStrictEqual(result, "opened");
	});
});
