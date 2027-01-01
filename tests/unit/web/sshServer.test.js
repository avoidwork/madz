import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { woodland } from "woodland";
import { createSshWebServer, parseTerminalSize } from "../../../src/web/sshServer.js";
import { isOriginAllowed } from "../../../src/web/origins.js";

/**
 * Build a woodland app for a test server, the way the composition root
 * (index.js / relay.js) does: the caller owns the app and its routes;
 * createSshWebServer owns only the HTTP/WS lifecycle.
 * @param {string[]} allowedOrigins - The Origin allowlist.
 * @returns {object} The woodland app.
 */
function makeApp(allowedOrigins = ["http://localhost:3000"]) {
	return woodland({
		autoIndex: true,
		origins: allowedOrigins,
		corsExpose: "Content-Type, Authorization",
	});
}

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
		resize: (cols, rows) => {
			shell._resized = { cols, rows };
		},
		kill: () => {
			shell._killed = true;
		},
		close: () => {
			shell._closed = true;
		},
	};
	return {
		spawn: (cmd, args, opts) => {
			shell._spawned = { cmd, args, opts };
			return shell;
		},
		_shell: shell,
	};
}

describe("parseTerminalSize", () => {
	it("passes valid dimensions through", () => {
		const params = new URLSearchParams("cols=120&rows=40");
		assert.deepStrictEqual(parseTerminalSize(params), { cols: 120, rows: 40 });
	});

	it("defaults to 80x24 when parameters are missing", () => {
		assert.deepStrictEqual(parseTerminalSize(new URLSearchParams("")), {
			cols: 80,
			rows: 24,
		});
	});

	it("defaults to 80x24 for non-numeric values", () => {
		const params = new URLSearchParams("cols=abc&rows=xyz");
		assert.deepStrictEqual(parseTerminalSize(params), { cols: 80, rows: 24 });
	});

	it("clamps values above the ceilings", () => {
		const params = new URLSearchParams("cols=99999&rows=99999");
		assert.deepStrictEqual(parseTerminalSize(params), { cols: 512, rows: 128 });
	});

	it("clamps values below the floors", () => {
		const params = new URLSearchParams("cols=1&rows=1");
		assert.deepStrictEqual(parseTerminalSize(params), { cols: 20, rows: 5 });
	});

	it("truncates float values to integers", () => {
		const params = new URLSearchParams("cols=120.7&rows=40.9");
		assert.deepStrictEqual(parseTerminalSize(params), { cols: 120, rows: 40 });
	});
});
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
			app: makeApp(),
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
			app: makeApp(),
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
			app: makeApp(),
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

	it("spawns the PTY at the querystring dimensions", async () => {
		const { server: srv, wss } = createSshWebServer({
			app: makeApp(),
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
		wss.emit("connection", ws, { url: "/ws?cols=120&rows=40" });

		assert.ok(ptyMock._shell, "PTY shell should be spawned");
		assert.strictEqual(ptyMock._shell._spawned.opts.cols, 120);
		assert.strictEqual(ptyMock._shell._spawned.opts.rows, 40);
	});

	it("spawns the PTY at 80x24 when the querystring is missing", async () => {
		const { server: srv, wss } = createSshWebServer({
			app: makeApp(),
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
		wss.emit("connection", ws, { url: "/ws" });

		assert.ok(ptyMock._shell);
		assert.strictEqual(ptyMock._shell._spawned.opts.cols, 80);
		assert.strictEqual(ptyMock._shell._spawned.opts.rows, 24);
	});

	it("spawns the PTY at 80x24 for invalid querystring values", async () => {
		const { server: srv, wss } = createSshWebServer({
			app: makeApp(),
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
		wss.emit("connection", ws, { url: "/ws?cols=abc&rows=xyz" });

		assert.ok(ptyMock._shell);
		assert.strictEqual(ptyMock._shell._spawned.opts.cols, 80);
		assert.strictEqual(ptyMock._shell._spawned.opts.rows, 24);
	});

	it("clamps out-of-range querystring values to the safe bounds", async () => {
		const { server: srv, wss } = createSshWebServer({
			app: makeApp(),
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
		wss.emit("connection", ws, { url: "/ws?cols=99999&rows=99999" });

		assert.ok(ptyMock._shell);
		assert.strictEqual(ptyMock._shell._spawned.opts.cols, 512);
		assert.strictEqual(ptyMock._shell._spawned.opts.rows, 128);
	});

	it("calls shell.resize for a JSON resize control frame without writing to shell", async () => {
		const { server: srv, wss } = createSshWebServer({
			app: makeApp(),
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
		assert.deepStrictEqual(
			ptyMock._shell._resized,
			{ cols: 120, rows: 40 },
			"shell.resize must be called with the frame dimensions",
		);
		assert.strictEqual(
			ptyMock._shell._written,
			undefined,
			"shell.write must NOT be called for a resize control frame",
		);
	});

	it("clamps resize control frame dimensions to safe bounds", async () => {
		const { server: srv, wss } = createSshWebServer({
			app: makeApp(),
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

		// Values above ceiling.
		ws._handlers.message(JSON.stringify({ type: "resize", cols: 99999, rows: 99999 }));
		assert.deepStrictEqual(ptyMock._shell._resized, { cols: 512, rows: 128 });

		// Reset and test below floor.
		ptyMock._shell._resized = undefined;
		ws._handlers.message(JSON.stringify({ type: "resize", cols: 1, rows: 1 }));
		assert.deepStrictEqual(ptyMock._shell._resized, { cols: 20, rows: 5 });
	});

	it("falls through to shell.write for non-resize JSON frames", async () => {
		const { server: srv, wss } = createSshWebServer({
			app: makeApp(),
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

		const frame = JSON.stringify({ type: "other", data: "test" });
		ws._handlers.message(frame);
		assert.strictEqual(
			ptyMock._shell._written,
			frame,
			"non-resize JSON frames must be written to the shell",
		);
		assert.strictEqual(ptyMock._shell._resized, undefined);
	});

	it("falls through to shell.write for malformed JSON starting with brace", async () => {
		const { server: srv, wss } = createSshWebServer({
			app: makeApp(),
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

		const malformed = '{not valid json "type" here';
		ws._handlers.message(malformed);
		assert.strictEqual(
			ptyMock._shell._written,
			malformed,
			"malformed JSON must fall through to shell.write",
		);
		assert.strictEqual(ptyMock._shell._resized, undefined);
	});

	it("skips shell.resize for a no-op resize control frame", async () => {
		const { server: srv, wss } = createSshWebServer({
			app: makeApp(),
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
		// Spawn at 120x40 so the frame below matches the PTY's dimensions.
		wss.emit("connection", ws, { url: "/ws?cols=120&rows=40" });
		assert.ok(ptyMock._shell);

		ws._handlers.message(JSON.stringify({ type: "resize", cols: 120, rows: 40 }));
		assert.strictEqual(
			ptyMock._shell._resized,
			undefined,
			"shell.resize must NOT be called when the frame matches the PTY size",
		);
		assert.strictEqual(
			ptyMock._shell._written,
			undefined,
			"shell.write must NOT be called for a resize control frame",
		);

		// A differing frame must still resize.
		ws._handlers.message(JSON.stringify({ type: "resize", cols: 100, rows: 30 }));
		assert.deepStrictEqual(
			ptyMock._shell._resized,
			{ cols: 100, rows: 30 },
			"shell.resize must be called for a differing frame",
		);
	});

	it("tears down the session on socket close", async () => {
		const { server: srv, wss } = createSshWebServer({
			app: makeApp(),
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
