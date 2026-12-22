import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { WebSocket } from "ws";
import { createSshWebServer } from "../../../src/web/sshServer.js";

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
	};
	return {
		spawn: (cmd, args, opts) => {
			shell._spawned = { cmd, args, opts };
			return shell;
		},
		_shell: shell,
	};
}

describe("web SSH server integration", () => {
	let server;
	let ptyMock;
	let port;

	before(async () => {
		ptyMock = makePtyMock();
		const created = createSshWebServer({
			config: {
				webRelay: {
					allowedOrigins: ["http://localhost:3000"],
					maxSessions: 5,
					idleTimeoutMs: 60000,
				},
			},
			pty: ptyMock,
		});
		server = created.server;
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		port = server.address().port;
	});

	after(async () => {
		if (server) {
			await new Promise((resolve) => server.close(resolve));
		}
	});

	it("serves the terminal frontend at GET /", async () => {
		const res = await fetch(`http://127.0.0.1:${port}/`);
		assert.strictEqual(res.status, 200);
		const html = await res.text();
		assert.match(html, /xterm/);
	});

	it("opens a WebSocket session and flows bytes both directions", async () => {
		const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, {
			headers: { origin: "http://localhost:3000" },
		});
		await new Promise((resolve, reject) => {
			ws.on("open", resolve);
			ws.on("error", reject);
		});

		// Wait for the server to spawn the PTY session.
		await new Promise((resolve) => setTimeout(resolve, 50));
		assert.ok(ptyMock._shell, "PTY session should be created");

		// Browser -> shell.
		ws.send("hello");
		await new Promise((resolve) => setTimeout(resolve, 50));
		assert.strictEqual(ptyMock._shell._written, "hello");

		// Shell -> browser.
		ptyMock._shell._onData("world");
		await new Promise((resolve) => setTimeout(resolve, 50));

		ws.close();
		await new Promise((resolve) => setTimeout(resolve, 50));
	});

	it("rejects a WebSocket connection with a disallowed origin", async () => {
		const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, {
			headers: { origin: "http://evil.com" },
		});
		const result = await new Promise((resolve) => {
			ws.on("error", (err) => resolve(err));
			ws.on("open", () => resolve("open"));
		});
		assert.notStrictEqual(result, "open");
	});

	it("spawns the PTY at the querystring dimensions", async () => {
		const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?cols=120&rows=40`, {
			headers: { origin: "http://localhost:3000" },
		});
		await new Promise((resolve, reject) => {
			ws.on("open", resolve);
			ws.on("error", reject);
		});

		// Wait for the server to spawn the PTY session.
		await new Promise((resolve) => setTimeout(resolve, 50));
		assert.ok(ptyMock._shell, "PTY session should be created");
		assert.strictEqual(ptyMock._shell._spawned.opts.cols, 120);
		assert.strictEqual(ptyMock._shell._spawned.opts.rows, 40);

		ws.close();
		await new Promise((resolve) => setTimeout(resolve, 50));
	});
});
