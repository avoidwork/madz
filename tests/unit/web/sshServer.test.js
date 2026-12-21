import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { createSshWebServer, isOriginAllowed } from "../../../src/web/sshServer.js";

function makePtyMock() {
	const shell = {
		onData: (fn) => {
			shell._onData = fn;
		},
		onExit: (fn) => {
			shell._onExit = fn;
		},
		write: (data) => {
			shell._written = (shell._written || "") + data;
		},
		kill: () => {
			shell._killed = true;
		},
		close: () => {
			shell._closed = true;
		},
		resize: (cols, rows) => {
			shell._resized = { cols, rows };
		},
	};
	return {
		spawn: (cmd, args) => {
			shell._spawned = { cmd, args };
			return shell;
		},
		_shell: shell,
	};
}

describe("isOriginAllowed", () => {
	it("returns true for an allowed origin", () => {
		assert.strictEqual(isOriginAllowed("http://localhost:3000", ["http://localhost:3000"]), true);
	});

	it("returns false for a disallowed origin", () => {
		assert.strictEqual(isOriginAllowed("http://evil.com", ["http://localhost:3000"]), false);
	});

	it("returns false for a missing origin", () => {
		assert.strictEqual(isOriginAllowed(undefined, ["http://localhost:3000"]), false);
	});
});

describe("createSshWebServer", () => {
	let server;
	let ptyMock;

	beforeEach(() => {
		ptyMock = makePtyMock();
	});

	afterEach(async () => {
		if (server) {
			await server.close();
			server = null;
		}
	});

	it("exports a createSshWebServer function", () => {
		assert.strictEqual(typeof createSshWebServer, "function");
	});

	it("rejects a WebSocket upgrade on a non-/ws path", async () => {
		const { server: srv } = createSshWebServer({
			config: { web: { allowedOrigins: ["http://localhost:3000"] } },
			pty: ptyMock,
		});
		server = srv;
		await new Promise((resolve) => srv.listen(0, "127.0.0.1", resolve));

		const status = await new Promise((resolve) => {
			const socket = {
				write: (data) => resolve(data),
				destroy: () => {},
			};
			srv.emit(
				"upgrade",
				{ url: "/", headers: { origin: "http://localhost:3000" } },
				socket,
				Buffer.alloc(0),
			);
		});
		assert.match(status, /404/);
	});

	it("rejects a WebSocket upgrade with a disallowed origin", async () => {
		const { server: srv } = createSshWebServer({
			config: { web: { allowedOrigins: ["http://localhost:3000"] } },
			pty: ptyMock,
		});
		server = srv;
		await new Promise((resolve) => srv.listen(0, "127.0.0.1", resolve));

		const status = await new Promise((resolve) => {
			const socket = {
				write: (data) => resolve(data),
				destroy: () => {},
			};
			srv.emit(
				"upgrade",
				{ url: "/ws", headers: { origin: "http://evil.com" } },
				socket,
				Buffer.alloc(0),
			);
		});
		assert.match(status, /403/);
	});

	it("opens a local PTY session on an allowed origin and pipes bytes", async () => {
		const { server: srv, wss } = createSshWebServer({
			config: { webRelay: { allowedOrigins: ["http://localhost:3000"] } },
			pty: ptyMock,
		});
		server = srv;
		await new Promise((resolve) => srv.listen(0, "127.0.0.1", resolve));

		const ws = {
			send: (data) => {
				ws._sent = data;
			},
			on: (event, fn) => {
				ws._handlers = ws._handlers || {};
				ws._handlers[event] = fn;
			},
			close: () => {
				if (ws._handlers?.close) ws._handlers.close();
			},
		};
		wss.emit("connection", ws);

		assert.ok(ptyMock._shell, "PTY shell should be spawned");
		// The shell must be a login shell so it sources the profile that
		// launches the Ink TUI.
		assert.strictEqual(ptyMock._shell._spawned.cmd, "/bin/bash");
		assert.deepStrictEqual(ptyMock._shell._spawned.args, ["-l"]);
		// Simulate terminal input flowing to the shell.
		ws._handlers.message("hello");
		assert.strictEqual(ptyMock._shell._written, "hello");
		// Simulate shell output flowing to the browser as a binary frame.
		ptyMock._shell._onData("world");
		assert.ok(Buffer.isBuffer(ws._sent), "output should be sent as a binary frame");
		assert.strictEqual(ws._sent.toString(), "world");
	});

	it("handles a resize control message without writing it to the shell", async () => {
		const { server: srv, wss } = createSshWebServer({
			config: { webRelay: { allowedOrigins: ["http://localhost:3000"] } },
			pty: ptyMock,
		});
		server = srv;
		await new Promise((resolve) => srv.listen(0, "127.0.0.1", resolve));

		const ws = {
			send: () => {},
			on: (event, fn) => {
				ws._handlers = ws._handlers || {};
				ws._handlers[event] = fn;
			},
			close: () => {
				if (ws._handlers?.close) ws._handlers.close();
			},
		};
		wss.emit("connection", ws);
		assert.ok(ptyMock._shell);

		ws._handlers.message(JSON.stringify({ type: "resize", cols: 120, rows: 40 }));
		assert.deepStrictEqual(ptyMock._shell._resized, { cols: 120, rows: 40 });
		assert.strictEqual(ptyMock._shell._written, undefined, "resize frame must not reach the shell");
	});

	it("tears down the session on socket close", async () => {
		const { server: srv, wss } = createSshWebServer({
			config: { webRelay: { allowedOrigins: ["http://localhost:3000"] } },
			pty: ptyMock,
		});
		server = srv;
		await new Promise((resolve) => srv.listen(0, "127.0.0.1", resolve));

		const ws = {
			send: () => {},
			on: (event, fn) => {
				ws._handlers = ws._handlers || {};
				ws._handlers[event] = fn;
			},
			close: () => {
				if (ws._handlers?.close) ws._handlers.close();
			},
		};
		wss.emit("connection", ws);
		assert.ok(ptyMock._shell);

		ws.close();
		assert.ok(ptyMock._shell._killed, "PTY shell should be killed on close");
	});
});
